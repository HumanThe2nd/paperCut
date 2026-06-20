import "server-only";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { documents, exportsTable, extractions, fhirResources } from "@/db/schema";
import { ApiError } from "./api";
import { reviewedExtractionSchema, type ReviewedExtraction } from "./extraction-schema";
import type { FhirBundle } from "./fhir";

export async function requireDocument(id: string) {
  const document = await db.query.documents.findFirst({ where: eq(documents.id, id) });
  if (!document) throw new ApiError(404, "Document not found.", "DOCUMENT_NOT_FOUND");
  return document;
}

export async function latestExtraction(id: string) {
  const row = await db.query.extractions.findFirst({
    where: eq(extractions.documentId, id),
    orderBy: [desc(extractions.createdAt)],
  });
  if (!row) throw new ApiError(409, "Extract the document before continuing.", "EXTRACTION_REQUIRED");
  return { row, data: reviewedExtractionSchema.parse(row.data) };
}

export async function insertExtraction(
  documentId: string,
  model: string,
  data: ReviewedExtraction,
) {
  const id = randomUUID();
  await db.insert(extractions).values({
    id,
    documentId,
    model,
    rawText: data.raw_transcription,
    data,
    overallConfidence: data.overall_confidence.toFixed(3),
  });
  return id;
}

export async function upsertFhir(documentId: string, bundle: FhirBundle) {
  await db
    .insert(fhirResources)
    .values({
      id: randomUUID(),
      documentId,
      resourceType: "Bundle",
      resource: bundle,
    })
    .onConflictDoUpdate({
      target: [fhirResources.documentId, fhirResources.resourceType],
      set: { resource: bundle, updatedAt: new Date() },
    });
}

export async function requireFhirBundle(documentId: string) {
  const row = await db.query.fhirResources.findFirst({
    where: eq(fhirResources.documentId, documentId),
  });
  if (!row) throw new ApiError(409, "Approve the document before exporting.", "FHIR_REQUIRED");
  return row.resource as FhirBundle;
}

export async function recordExport(documentId: string, format: string, filepath: string) {
  await db
    .insert(exportsTable)
    .values({ id: randomUUID(), documentId, format, filepath })
    .onConflictDoUpdate({
      target: [exportsTable.documentId, exportsTable.format],
      set: { filepath, updatedAt: new Date() },
    });
}
