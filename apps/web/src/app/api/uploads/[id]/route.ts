import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { enqueueYouTubeUploadJob } from "@/lib/queue";

const patchSchema = z.object({
  action: z.enum(["CANCEL", "RETRY"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.uploadJob.findFirst({
    where: { id, userId: session.userId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Upload job not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  if (parsed.data.action === "CANCEL") {
    if (existing.status === "COMPLETED") {
      return NextResponse.json({ error: "Cannot cancel completed upload" }, { status: 400 });
    }
    const updated = await prisma.uploadJob.update({
      where: { id },
      data: { status: "CANCELLED", errorMessage: "Cancelled by user" },
    });
    return NextResponse.json({ job: updated });
  }

  if (existing.status !== "FAILED" && existing.status !== "CANCELLED") {
    return NextResponse.json(
      { error: "Only failed or cancelled upload jobs can be retried" },
      { status: 400 }
    );
  }

  const updated = await prisma.uploadJob.update({
    where: { id },
    data: {
      status: "QUEUED",
      progress: 0,
      bytesUploaded: 0n,
      errorMessage: null,
      retryCount: existing.retryCount + 1,
      startedAt: null,
      completedAt: null,
    },
  });

  await enqueueYouTubeUploadJob({ uploadJobId: updated.id });
  return NextResponse.json({ job: updated });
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
  const existing = await prisma.uploadJob.findFirst({
    where: { id, userId: session.userId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Upload job not found" }, { status: 404 });
  }
  if (existing.status === "RUNNING") {
    return NextResponse.json({ error: "Cancel running upload first" }, { status: 400 });
  }

  await prisma.uploadJob.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
