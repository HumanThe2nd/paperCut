import "server-only";
import { stringify } from "csv-stringify/sync";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { DocumentRow } from "@/db/schema";
import type { FhirBundle } from "./fhir";
import { buildHl7 } from "./hl7";
import type { ReviewedExtraction, ReviewedField } from "./extraction-schema";

export type ExportFormat = "fhir" | "hl7" | "csv" | "pdf" | "docx";

export const exportMetadata: Record<
  ExportFormat,
  { extension: string; mime: string; label: string }
> = {
  fhir: { extension: "fhir.json", mime: "application/fhir+json", label: "FHIR JSON" },
  hl7: { extension: "hl7", mime: "text/plain; charset=utf-8", label: "HL7 v2" },
  csv: { extension: "csv", mime: "text/csv; charset=utf-8", label: "CSV" },
  pdf: { extension: "pdf", mime: "application/pdf", label: "PDF" },
  docx: {
    extension: "docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    label: "DOCX",
  },
};

type FlatRow = {
  section: string;
  key: string;
  value: string;
  confidence: number;
  language: string;
  verified: boolean;
};

function addRecordRows(rows: FlatRow[], section: string, record: Record<string, ReviewedField>) {
  for (const [key, field] of Object.entries(record)) {
    rows.push({
      section,
      key,
      value: field.value ?? "",
      confidence: field.confidence,
      language: "",
      verified: field.verified,
    });
  }
}

export function flattenExtraction(data: ReviewedExtraction): FlatRow[] {
  const rows: FlatRow[] = [];
  addRecordRows(rows, "patient", data.patient);
  addRecordRows(rows, "transfer", data.transfer);
  data.medications.forEach((item, index) => addRecordRows(rows, `medications.${index + 1}`, item));
  data.allergies.forEach((item, index) => addRecordRows(rows, `allergies.${index + 1}`, item));
  data.conditions.forEach((item, index) => addRecordRows(rows, `conditions.${index + 1}`, item));
  data.additional_fields.forEach((field) =>
    rows.push({
      section: field.section || "additional",
      key: field.label,
      value: field.value ?? "",
      confidence: field.confidence,
      language: field.language,
      verified: field.verified,
    }),
  );
  return rows;
}

function summaryLines(document: DocumentRow, data: ReviewedExtraction) {
  const lines = [
    `Source: ${document.filename}`,
    `Document type: ${data.document_type}`,
    `Languages: ${data.detected_languages.join(", ") || "Unknown"}`,
    `Approved: ${document.approvedAt?.toISOString() ?? "Not approved"}`,
  ];
  for (const row of flattenExtraction(data)) {
    lines.push(
      `${row.section} · ${row.key}: ${row.value || "—"} (${Math.round(row.confidence * 100)}%${
        row.verified ? ", verified" : ""
      })`,
    );
  }
  return lines;
}

async function buildPdf(document: DocumentRow, data: ReviewedExtraction) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageSize: [number, number] = [612, 792];
  let page = pdf.addPage(pageSize);
  let y = 748;

  const drawLine = (text: string, options?: { bold?: boolean; size?: number; color?: ReturnType<typeof rgb> }) => {
    const size = options?.size ?? 10;
    const font = options?.bold ? bold : regular;
    const maxWidth = 520;
    const words = text.split(/\s+/);
    let line = "";
    const wrapped: string[] = [];
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) > maxWidth && line) {
        wrapped.push(line);
        line = word;
      } else line = candidate;
    }
    if (line) wrapped.push(line);
    for (const item of wrapped) {
      if (y < 48) {
        page = pdf.addPage(pageSize);
        y = 748;
      }
      page.drawText(item, {
        x: 46,
        y,
        size,
        font,
        color: options?.color ?? rgb(0.12, 0.16, 0.22),
      });
      y -= size + 5;
    }
  };

  drawLine("PaperCut — Approved healthcare document summary", { bold: true, size: 17, color: rgb(0.05, 0.27, 0.4) });
  y -= 8;
  summaryLines(document, data).forEach((line, index) => {
    drawLine(line, { bold: index < 4 && index !== 0, size: index < 4 ? 10.5 : 9.5 });
    if (index === 3) y -= 12;
  });
  return Buffer.from(await pdf.save());
}

async function buildDocx(document: DocumentRow, data: ReviewedExtraction) {
  const [source, type, languages, approved, ...fields] = summaryLines(document, data);
  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            text: "PaperCut — Approved healthcare document summary",
            heading: HeadingLevel.TITLE,
          }),
          ...[source, type, languages, approved].map(
            (text) => new Paragraph({ children: [new TextRun({ text, bold: true })] }),
          ),
          new Paragraph({ text: "Reviewed data", heading: HeadingLevel.HEADING_1 }),
          ...fields.map((text) => new Paragraph({ text, spacing: { after: 80 } })),
        ],
      },
    ],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}

export async function generateExport(
  format: ExportFormat,
  document: DocumentRow,
  data: ReviewedExtraction,
  fhir: FhirBundle,
) {
  switch (format) {
    case "fhir":
      return Buffer.from(`${JSON.stringify(fhir, null, 2)}\n`, "utf8");
    case "hl7":
      return Buffer.from(buildHl7(data), "utf8");
    case "csv":
      return Buffer.from(
        stringify(flattenExtraction(data), {
          header: true,
          columns: ["section", "key", "value", "confidence", "language", "verified"],
        }),
        "utf8",
      );
    case "pdf":
      return buildPdf(document, data);
    case "docx":
      return buildDocx(document, data);
  }
}
