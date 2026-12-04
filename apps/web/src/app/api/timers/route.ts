import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { createTimerConfigSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const timers = await prisma.timerConfiguration.findMany({
    where: { userId: session.userId },
    orderBy: { updatedAt: "desc" },
    include: {
      template: {
        select: { id: true, name: true, category: true },
      },
    },
  });

  return NextResponse.json({ timers });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createTimerConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid timer configuration", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const created = await prisma.timerConfiguration.create({
      data: {
        userId: session.userId,
        templateId: parsed.data.templateId ?? null,
        name: parsed.data.name,
        description: parsed.data.description ?? "",
        durationSeconds: parsed.data.durationSeconds,
        style: parsed.data.style,
        resolution: parsed.data.resolution,
        aspectRatio: parsed.data.aspectRatio,
        fps: parsed.data.fps,
        customization: parsed.data.customization,
        audioSettings: parsed.data.audioSettings,
      },
    });

    return NextResponse.json({ timer: created }, { status: 201 });
  } catch (error) {
    console.error("[Timers POST Error]", error);
    return NextResponse.json({ error: "Failed to save timer configuration" }, { status: 500 });
  }
}
