import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import type { TimerStyle } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { BATCH_JOB_INCLUDE, serializeBatchJob } from "@/lib/batch-jobs";
import {
  BatchGeneratorClient,
  type BatchTemplateOption,
} from "@/components/batch/BatchGeneratorClient";

export default async function BatchGeneratorPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [templates, batches] = await Promise.all([
    prisma.timerTemplate.findMany({
      where: { OR: [{ isSystem: true }, { userId: session.userId }] },
      orderBy: [{ isSystem: "asc" }, { category: "asc" }, { name: "asc" }],
      select: { id: true, name: true, category: true, style: true },
    }),
    prisma.batchJob.findMany({
      where: { userId: session.userId },
      include: BATCH_JOB_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
  ]);

  const mappedTemplates: BatchTemplateOption[] = templates.map((t) => ({
    id: t.id,
    name: t.name,
    category: t.category,
    style: t.style as TimerStyle,
  }));

  return (
    <BatchGeneratorClient
      templates={mappedTemplates}
      initialBatches={batches.map(serializeBatchJob)}
    />
  );
}
