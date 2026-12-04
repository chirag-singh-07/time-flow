import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import {
  DEFAULT_TIMER_CUSTOMIZATION,
  computeTotalFrames,
  createBatchJobSchema,
  type TimerCustomization,
} from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { enqueueVideoRenderJob } from "@/lib/queue";
import { BATCH_JOB_INCLUDE, serializeBatchJob } from "@/lib/batch-jobs";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const batches = await prisma.batchJob.findMany({
    where: { userId: session.userId },
    include: BATCH_JOB_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  return NextResponse.json({ batches: batches.map(serializeBatchJob) });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createBatchJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid batch request" },
        { status: 400 }
      );
    }

    const templateIds = Array.from(
      new Set(
        parsed.data.items
          .map((i) => i.templateId)
          .filter((id): id is string => Boolean(id))
      )
    );

    const templates = templateIds.length
      ? await prisma.timerTemplate.findMany({
          where: {
            id: { in: templateIds },
            OR: [{ isSystem: true }, { userId: session.userId }],
          },
        })
      : [];
    const templateMap = new Map(templates.map((t) => [t.id, t]));

    const batch = await prisma.$transaction(async (tx) => {
      const createdBatch = await tx.batchJob.create({
        data: {
          userId: session.userId,
          name: parsed.data.name,
          status: "QUEUED",
          totalItems: parsed.data.items.length,
          completedItems: 0,
          failedItems: 0,
          concurrency: parsed.data.concurrency,
          sourceType: parsed.data.sourceType,
        },
      });

      for (let idx = 0; idx < parsed.data.items.length; idx++) {
        const item = parsed.data.items[idx]!;
        const tpl = item.templateId ? templateMap.get(item.templateId) : undefined;
        const tplCustom = (tpl?.customization ?? {}) as Partial<TimerCustomization>;

        const customization: TimerCustomization = {
          ...DEFAULT_TIMER_CUSTOMIZATION,
          ...tplCustom,
          showLabel: item.showLabel,
          label: item.label,
        };

        const timerConfig = await tx.timerConfiguration.create({
          data: {
            userId: session.userId,
            templateId: tpl?.id ?? null,
            name: item.title,
            description: `Batch item (${parsed.data.name})`,
            durationSeconds: item.durationSeconds,
            style: item.style,
            resolution: item.resolution,
            aspectRatio: item.aspectRatio,
            fps: item.fps,
            customization,
            audioSettings: {
              mode: "NONE",
              volume: 0.7,
              fadeInSeconds: 1,
              fadeOutSeconds: 2,
              bellAtEnd: true,
            },
          },
        });

        await tx.renderJob.create({
          data: {
            userId: session.userId,
            timerConfigId: timerConfig.id,
            batchJobId: createdBatch.id,
            status: "QUEUED",
            strategy: item.strategy,
            progress: 0,
            currentFrame: 0,
            totalFrames: computeTotalFrames(item.durationSeconds, item.fps),
            fps: item.fps,
            resolution: item.resolution,
            aspectRatio: item.aspectRatio,
            bitrateKbps: item.bitrateKbps,
          },
        });
      }

      return tx.batchJob.findUniqueOrThrow({
        where: { id: createdBatch.id },
        include: BATCH_JOB_INCLUDE,
      });
    });

    // Enqueue all render jobs onto BullMQ when Redis is active (or DB worker picks them up)
    let queueMode: "bullmq" | "db-queue" = "db-queue";
    for (const rJob of batch.renderJobs) {
      queueMode = await enqueueVideoRenderJob({
        renderJobId: rJob.id,
        requestedStrategy:
          rJob.strategy === "FFMPEG_FAST_PATH" || rJob.strategy === "REMOTION"
            ? rJob.strategy
            : "AUTO",
      });
    }

    return NextResponse.json(
      { batch: serializeBatchJob(batch), queueMode },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Batches POST Error]", error);
    return NextResponse.json({ error: "Failed to create batch job" }, { status: 500 });
  }
}
