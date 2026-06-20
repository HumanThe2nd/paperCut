import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { integrationEvents } from "@/db/schema";
import { apiError, ApiError, assertUuid } from "@/lib/api";
import { latestExtraction, requireDocument } from "@/lib/documents";
import { buildFhirBundle } from "@/lib/fhir";
import { buildHl7 } from "@/lib/hl7";
import { requireIntegrationAuth } from "@/lib/integration-auth";
import { importFhirBundle, importHl7Message, persistImport } from "@/lib/importers";
import { processingJob, publicJob } from "@/lib/jobs";

export const runtime = "nodejs";

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: { name?: string; arguments?: Record<string, unknown> } };
const tools = [
  { name: "import_fhir_bundle", description: "Import a synthetic FHIR R4 Bundle into PaperCut for review.", inputSchema: { type: "object", properties: { bundle: { type: "object" } }, required: ["bundle"] } },
  { name: "import_hl7_message", description: "Import a synthetic HL7 v2.5.1 message into PaperCut for review.", inputSchema: { type: "object", properties: { message: { type: "string" } }, required: ["message"] } },
  { name: "get_processing_job", description: "Get durable extraction progress for a PaperCut job.", inputSchema: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"] } },
  { name: "get_document", description: "Read a PaperCut document and its latest reviewed extraction.", inputSchema: { type: "object", properties: { document_id: { type: "string" } }, required: ["document_id"] } },
  { name: "export_document", description: "Return an approved document as FHIR R4 JSON or HL7 v2.5.1 text.", inputSchema: { type: "object", properties: { document_id: { type: "string" }, format: { type: "string", enum: ["fhir", "hl7"] } }, required: ["document_id", "format"] } },
] as const;

function rpc(id: Rpc["id"], result: unknown) {
  return Response.json({ jsonrpc: "2.0", id: id ?? null, result });
}

function content(value: unknown) {
  return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] };
}

async function callTool(name: string, args: Record<string, unknown>) {
  if (name === "import_fhir_bundle") {
    const data = importFhirBundle(args.bundle);
    const result = await persistImport("fhir", JSON.stringify(args.bundle), data);
    return content({ document_id: result.documentId, status: "review" });
  }
  if (name === "import_hl7_message") {
    const message = String(args.message ?? "");
    const result = await persistImport("hl7", message, importHl7Message(message));
    return content({ document_id: result.documentId, status: "review" });
  }
  if (name === "get_processing_job") {
    const { job, batches } = await processingJob(assertUuid(String(args.job_id ?? "")));
    return content(publicJob(job, batches));
  }
  if (name === "get_document") {
    const id = assertUuid(String(args.document_id ?? ""));
    const document = await requireDocument(id);
    const extraction = await latestExtraction(id);
    return content({ document: { id, filename: document.filename, status: document.status }, extraction: extraction.data });
  }
  if (name === "export_document") {
    const id = assertUuid(String(args.document_id ?? ""));
    const format = String(args.format ?? "");
    const document = await requireDocument(id);
    if (document.status !== "approved") throw new ApiError(409, "Approve the document before MCP export.", "APPROVAL_REQUIRED");
    const extraction = await latestExtraction(id);
    const payload = format === "fhir"
      ? JSON.stringify(buildFhirBundle(id, document.filename, extraction.data, "approved"), null, 2)
      : format === "hl7" ? buildHl7(extraction.data) : null;
    if (!payload) throw new ApiError(422, "Format must be fhir or hl7.", "INVALID_FORMAT");
    await db.insert(integrationEvents).values({ id: randomUUID(), documentId: id, direction: "outbound", format, status: "completed", payload });
    return content(payload);
  }
  throw new ApiError(404, "Unknown MCP tool.", "TOOL_NOT_FOUND");
}

export async function POST(request: Request) {
  try {
    requireIntegrationAuth(request);
    const body = await request.json() as Rpc;
    if (body.method === "initialize") return rpc(body.id, { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "papercut-emr-demo", version: "0.2.0" } });
    if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (body.method === "tools/list") return rpc(body.id, { tools });
    if (body.method === "tools/call") {
      if (!body.params?.name) throw new ApiError(422, "MCP tool name is required.", "INVALID_MCP_REQUEST");
      return rpc(body.id, await callTool(body.params.name, body.params.arguments ?? {}));
    }
    throw new ApiError(404, "Unsupported MCP method.", "METHOD_NOT_FOUND");
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: error.message, data: { code: error.code } } }, { status: error.status });
    }
    return apiError(error);
  }
}

export async function GET(request: Request) {
  try {
    requireIntegrationAuth(request);
    return Response.json({ name: "papercut-emr-demo", transport: "streamable-http", protocol_version: "2025-03-26", tools: tools.map((tool) => tool.name) });
  } catch (error) { return apiError(error); }
}
