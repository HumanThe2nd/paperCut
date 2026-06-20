import { apiError } from "@/lib/api";
import { requireIntegrationAuth } from "@/lib/integration-auth";
import { importHl7Message, persistImport } from "@/lib/importers";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    requireIntegrationAuth(request);
    const message = await request.text();
    const result = await persistImport("hl7", message, importHl7Message(message));
    return Response.json({ document_id: result.documentId, status: "review" }, { status: 201 });
  } catch (error) { return apiError(error); }
}
