import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { extractions } from "@/db/schema";
import { apiError, assertUuid } from "@/lib/api";
import { requireDocument } from "@/lib/documents";
import { latestProcessingJob, publicJob } from "@/lib/jobs";
import { reviewedExtractionSchema } from "@/lib/extraction-schema";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = assertUuid((await params).id);
    const document = await requireDocument(id);
    const extraction = await db.query.extractions.findFirst({
      where: eq(extractions.documentId, id),
      orderBy: [desc(extractions.createdAt)],
    });
    // Preserve read compatibility during rolling deployments before the additive
    // processing-job migration has reached every environment.
    const job = await latestProcessingJob(id).catch(() => undefined);
    return Response.json({
      document: {
        id: document.id,
        filename: document.filename,
        mime: document.mime,
        page_count: document.pageCount,
        status: document.status,
        error_message: document.errorMessage,
        approved_at: document.approvedAt?.toISOString() ?? null,
        created_at: document.createdAt.toISOString(),
        page_urls: Array.from(
          { length: document.pageCount },
          (_, index) => `/api/documents/${id}/pages/${index + 1}`,
        ),
      },
      extraction: extraction
        ? {
            id: extraction.id,
            model: extraction.model,
            data: reviewedExtractionSchema.parse(extraction.data),
            created_at: extraction.createdAt.toISOString(),
            updated_at: extraction.updatedAt.toISOString(),
          }
        : null,
      job: job ? publicJob(job) : null,
    });
  } catch (error) {
    return apiError(error);
  }
}
