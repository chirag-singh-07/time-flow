import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { UPLOAD_JOB_INCLUDE, serializeUploadJob } from "@/lib/upload-jobs";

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
          const jobs = await prisma.uploadJob.findMany({
            where: { userId: session.userId },
            include: UPLOAD_JOB_INCLUDE,
            orderBy: { createdAt: "desc" },
            take: 30,
          });

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ jobs: jobs.map(serializeUploadJob) })}\n\n`
            )
          );
        } catch {
          // ignore transient blip
        }
      };

      await pushSnapshot();
      const interval = setInterval(() => {
        void pushSnapshot();
      }, 1000);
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
