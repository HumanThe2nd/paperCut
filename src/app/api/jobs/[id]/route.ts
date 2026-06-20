import { apiError, assertUuid } from "@/lib/api";
import { processingJob, publicJob } from "@/lib/jobs";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { job, batches } = await processingJob(assertUuid((await params).id));
    return Response.json({ job: publicJob(job, batches) });
  } catch (error) {
    return apiError(error);
  }
}
