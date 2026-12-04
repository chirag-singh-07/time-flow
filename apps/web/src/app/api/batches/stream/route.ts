import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { BATCH_JOB_INCLUDE, serializeBatchJob } from "@/lib/batch-jobs";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;

      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(interval);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener("abort", close);

      const pushSnapshot = async () => {
        if (closed) return;
        try {
          const batches = await prisma.batchJob.findMany({
            where: { userId: session.userId },
            include: BATCH_JOB_INCLUDE,
            orderBy: { createdAt: "desc" },
            take: 25,
          });

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ batches: batches.map(serializeBatchJob) })}\n\n`
            )
          );
        } catch {
          // ignore transient blip
        }
      };

      await pushSnapshot();
      const interval = setInterval(() => {
        void pushSnapshot();
      }, 1200);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
