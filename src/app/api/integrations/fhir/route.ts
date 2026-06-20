import { apiError } from "@/lib/api";
import { requireIntegrationAuth } from "@/lib/integration-auth";
import { importFhirBundle, persistImport } from "@/lib/importers";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    requireIntegrationAuth(request);
    const payload = await request.json();
    const result = await persistImport("fhir", JSON.stringify(payload), importFhirBundle(payload));
    return Response.json({ document_id: result.documentId, status: "review" }, { status: 201 });
  } catch (error) { return apiError(error); }
}
