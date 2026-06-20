import { eq } from "drizzle-orm";
import { db } from "@/db";
import { documents, exportsTable } from "@/db/schema";
import { apiError, ApiError, assertUuid } from "@/lib/api";
import { insertExtraction, requireDocument, upsertFhir } from "@/lib/documents";
import { buildFhirBundle } from "@/lib/fhir";
import { extractHealthcareDocument } from "@/lib/openai-extraction";
import { listPagePaths, removeDocumentExports } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = assertUuid((await params).id);
  try {
    const document = await requireDocument(id);
    const force = new URL(request.url).searchParams.get("force") === "true";
    if (document.status === "processing") {
      throw new ApiError(409, "Extraction is already in progress.", "ALREADY_PROCESSING");
    }
    if (document.status === "approved" && !force) {
      throw new ApiError(409, "Approved documents require an explicit retry.", "DOCUMENT_APPROVED");
    }
    await db.delete(exportsTable).where(eq(exportsTable.documentId, id));
    await removeDocumentExports(id);
    await db
      .update(documents)
      .set({ status: "processing", approvedAt: null, errorMessage: null, updatedAt: new Date() })
      .where(eq(documents.id, id));

    const result = await extractHealthcareDocument(await listPagePaths(id));
    await insertExtraction(id, result.model, result.data);
    const bundle = buildFhirBundle(id, document.filename, result.data, "awaiting-review");
    await upsertFhir(id, bundle);
    await db
      .update(documents)
      .set({ status: "review", approvedAt: null, errorMessage: null, updatedAt: new Date() })
      .where(eq(documents.id, id));
    return Response.json({ document_id: id, status: "review", extraction: result.data });
  } catch (error) {
    await db
      .update(documents)
      .set({
        status: "failed",
        errorMessage: error instanceof Error ? error.message : "Extraction failed.",
        updatedAt: new Date(),
      })
      .where(eq(documents.id, id))
      .catch(() => undefined);
    return apiError(error);
  }
}
