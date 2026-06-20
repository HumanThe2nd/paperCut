import { apiError, assertUuid } from "@/lib/api";
import { processingJob, publicJob, retryProcessingJob } from "@/lib/jobs";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = assertUuid((await params).id);
    await retryProcessingJob(id);
    const { job, batches } = await processingJob(id);
    return Response.json({ job: publicJob(job, batches) }, { status: 202 });
  } catch (error) {
    return apiError(error);
  }
}
