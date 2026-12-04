import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import type { TimerCustomization, TimerStyle } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { TemplatesLibraryClient } from "@/components/templates/TemplatesLibraryClient";
import type { TemplateRecord } from "@/components/timer/TimerStudioClient";

export default async function TemplatesPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const templates = await prisma.timerTemplate.findMany({
    where: { OR: [{ isSystem: true }, { userId: session.userId }] },
    orderBy: [{ isSystem: "asc" }, { category: "asc" }, { name: "asc" }],
  });

  const mapped: TemplateRecord[] = templates.map((tpl) => ({
    id: tpl.id,
    name: tpl.name,
    description: tpl.description,
    category: tpl.category,
    style: tpl.style as TimerStyle,
    customization: tpl.customization as unknown as TimerCustomization,
    isSystem: tpl.isSystem,
  }));

  return <TemplatesLibraryClient initialTemplates={mapped} />;
}
