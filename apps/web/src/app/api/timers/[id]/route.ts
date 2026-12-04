import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { updateTimerConfigSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const timer = await prisma.timerConfiguration.findFirst({
    where: { id, userId: session.userId },
  });

  if (!timer) {
    return NextResponse.json({ error: "Timer configuration not found" }, { status: 404 });
  }

  return NextResponse.json({ timer });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.timerConfiguration.findFirst({
    where: { id, userId: session.userId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Timer configuration not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = updateTimerConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid timer update" },
      { status: 400 }
    );
  }

  const updated = await prisma.timerConfiguration.update({
    where: { id },
    data: {
      name: parsed.data.name,
      description: parsed.data.description,
      durationSeconds: parsed.data.durationSeconds,
      style: parsed.data.style,
      resolution: parsed.data.resolution,
      aspectRatio: parsed.data.aspectRatio,
      fps: parsed.data.fps,
      customization: parsed.data.customization,
      audioSettings: parsed.data.audioSettings,
      templateId: parsed.data.templateId,
    },
  });

  return NextResponse.json({ timer: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.timerConfiguration.findFirst({
    where: { id, userId: session.userId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Timer configuration not found" }, { status: 404 });
  }

  await prisma.timerConfiguration.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
