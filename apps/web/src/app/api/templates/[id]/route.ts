import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { updateTemplateSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.timerTemplate.findFirst({
    where: { id, userId: session.userId, isSystem: false },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Custom template not found or cannot modify system template" },
      { status: 404 }
    );
  }

  const body = await request.json();
  const parsed = updateTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid template update" },
      { status: 400 }
    );
  }

  const updated = await prisma.timerTemplate.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json({ template: updated });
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
  const existing = await prisma.timerTemplate.findFirst({
    where: { id, userId: session.userId, isSystem: false },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Custom template not found or cannot delete system template" },
      { status: 404 }
    );
  }

  await prisma.timerTemplate.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
