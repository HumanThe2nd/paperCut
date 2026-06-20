import { eq } from "drizzle-orm";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { apiError, assertUuid } from "@/lib/api";
import { latestExtraction, requireDocument, upsertFhir } from "@/lib/documents";
import { buildFhirBundle } from "@/lib/fhir";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = assertUuid((await params).id);
    const document = await requireDocument(id);
    const extraction = await latestExtraction(id);
    const bundle = buildFhirBundle(id, document.filename, extraction.data, "approved");
    await upsertFhir(id, bundle);
    const approvedAt = new Date();
    await db
      .update(documents)
      .set({ status: "approved", approvedAt, errorMessage: null, updatedAt: approvedAt })
      .where(eq(documents.id, id));
    return Response.json({ document_id: id, status: "approved", approved_at: approvedAt, bundle });
  } catch (error) {
    return apiError(error);
  }
}
