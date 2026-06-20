import { eq } from "drizzle-orm";
import { db } from "@/db";
import { randomUUID } from "node:crypto";
import { documents, exportsTable, extractionRevisions, extractions } from "@/db/schema";
import { apiError, assertUuid } from "@/lib/api";
import { latestExtraction, requireDocument, upsertFhir } from "@/lib/documents";
import { prepareReviewedExtraction, reviewedExtractionSchema } from "@/lib/extraction-schema";
import { buildFhirBundle } from "@/lib/fhir";
import { removeDocumentExports } from "@/lib/storage";

export const runtime = "nodejs";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = assertUuid((await params).id);
    const document = await requireDocument(id);
    const payload = (await request.json()) as { data?: unknown; reason?: string };
    const data = prepareReviewedExtraction(reviewedExtractionSchema.parse(payload.data));
    const current = await latestExtraction(id);
    const bundle = buildFhirBundle(id, document.filename, data, "awaiting-review");

    await db.transaction(async (tx) => {
      await tx
        .update(extractions)
        .set({
          data,
          rawText: data.raw_transcription,
          overallConfidence: data.overall_confidence.toFixed(3),
          updatedAt: new Date(),
        })
        .where(eq(extractions.id, current.row.id));
      await tx.insert(extractionRevisions).values({
        id: randomUUID(), extractionId: current.row.id, documentId: id,
        reason: payload.reason === "manual" ? "manual" : "autosave", data,
      });
      await tx.delete(exportsTable).where(eq(exportsTable.documentId, id));
      await tx
        .update(documents)
        .set({ status: "review", approvedAt: null, errorMessage: null, updatedAt: new Date() })
        .where(eq(documents.id, id));
    });
    await upsertFhir(id, bundle);
    await removeDocumentExports(id);
    return Response.json({ document_id: id, status: "review", extraction: data });
  } catch (error) {
    return apiError(error);
  }
}
