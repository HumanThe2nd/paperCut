import { eq } from "drizzle-orm";
import { db } from "@/db";
import { documents, exportsTable } from "@/db/schema";
import { apiError, ApiError, assertUuid } from "@/lib/api";
import { requireDocument } from "@/lib/documents";
import { enqueueProcessingJob } from "@/lib/jobs";
import { removeDocumentExports } from "@/lib/storage";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = assertUuid((await params).id);
  try {
    const document = await requireDocument(id);
    const force = new URL(request.url).searchParams.get("force") === "true";
    if (["queued", "rendering", "extracting", "processing"].includes(document.status)) {
      throw new ApiError(409, "Extraction is already in progress.", "ALREADY_PROCESSING");
    }
    if (document.status === "approved" && !force) {
      throw new ApiError(409, "Approved documents require an explicit retry.", "DOCUMENT_APPROVED");
    }
    await db.delete(exportsTable).where(eq(exportsTable.documentId, id));
    await removeDocumentExports(id);
    await db
      .update(documents)
      .set({ status: "queued", approvedAt: null, errorMessage: null, updatedAt: new Date() })
      .where(eq(documents.id, id));
    const job = await enqueueProcessingJob(id);
    return Response.json({ document_id: id, status: "queued", job_id: job.id }, { status: 202 });
  } catch (error) {
    return apiError(error);
  }
}
