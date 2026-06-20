import { apiError, ApiError, assertUuid } from "@/lib/api";
import { latestExtraction, recordExport, requireDocument, requireFhirBundle } from "@/lib/documents";
import { exportMetadata, generateExport, type ExportFormat } from "@/lib/exporters";
import { writeExport } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = assertUuid((await params).id);
    const format = new URL(request.url).searchParams.get("format") as ExportFormat | null;
    if (!format || !(format in exportMetadata)) {
      throw new ApiError(400, "Choose fhir, hl7, csv, pdf, or docx.", "INVALID_EXPORT_FORMAT");
    }
    const document = await requireDocument(id);
    if (document.status !== "approved") {
      throw new ApiError(409, "Approve the reviewed data before exporting.", "APPROVAL_REQUIRED");
    }
    const extraction = await latestExtraction(id);
    const bundle = await requireFhirBundle(id);
    const metadata = exportMetadata[format];
    const output = await generateExport(format, document, extraction.data, bundle);
    const filepath = await writeExport(id, metadata.extension, output);
    await recordExport(id, format, filepath);
    return new Response(new Uint8Array(output), {
      headers: {
        "Content-Type": metadata.mime,
        "Content-Disposition": `attachment; filename="${id}.${metadata.extension}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
