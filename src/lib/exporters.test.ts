import { describe, expect, it } from "vitest";
import { generateExport } from "./exporters";
import { buildFhirBundle } from "./fhir";
import { syntheticExtraction } from "@/test/fixtures";
import type { DocumentRow } from "@/db/schema";

const document: DocumentRow = {
  id: "11111111-1111-4111-8111-111111111111", filename: "synthetic-transfer.pdf",
  filepath: "/tmp/synthetic-transfer.pdf", mime: "application/pdf", pageCount: 2,
  status: "approved", errorMessage: null, approvedAt: new Date("2026-06-20T12:00:00Z"),
  createdAt: new Date("2026-06-20T11:00:00Z"), updatedAt: new Date("2026-06-20T12:00:00Z"),
};

describe("export generators", () => {
  it("creates CSV, PDF, DOCX, FHIR, and HL7 artifacts", async () => {
    const extraction = syntheticExtraction();
    const bundle = buildFhirBundle(document.id, document.filename, extraction, "approved");
    const csv = await generateExport("csv", document, extraction, bundle);
    expect(csv.toString()).toContain("Insurance,Plan,DEMO-PLAN");
    expect((await generateExport("pdf", document, extraction, bundle)).subarray(0, 4).toString()).toBe("%PDF");
    expect((await generateExport("docx", document, extraction, bundle)).subarray(0, 2).toString()).toBe("PK");
    expect((await generateExport("fhir", document, extraction, bundle)).toString()).toContain('"resourceType": "Bundle"');
    expect((await generateExport("hl7", document, extraction, bundle)).toString()).toContain("MSH|^~\\&");
  });
});
