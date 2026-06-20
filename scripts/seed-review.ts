import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, sqlClient } from "@/db";
import { documents, extractions, fhirResources } from "@/db/schema";
import { buildFhirBundle } from "@/lib/fhir";
import { syntheticExtraction } from "@/test/fixtures";

async function main() {
  const documentId = process.argv[2];
  if (!documentId) throw new Error("Usage: npm run demo:seed-review -- <document-id>");
  const document = await db.query.documents.findFirst({ where: eq(documents.id, documentId) });
  if (!document) throw new Error("Document not found.");
  const extraction = syntheticExtraction();
  await db.insert(extractions).values({
    id: randomUUID(), documentId, model: "synthetic-test-fixture",
    rawText: extraction.raw_transcription, data: extraction,
    overallConfidence: extraction.overall_confidence.toFixed(3),
  });
  const bundle = buildFhirBundle(documentId, document.filename, extraction, "awaiting-review");
  await db.insert(fhirResources).values({
    id: randomUUID(), documentId, resourceType: "Bundle", resource: bundle,
  }).onConflictDoUpdate({
    target: [fhirResources.documentId, fhirResources.resourceType],
    set: { resource: bundle, updatedAt: new Date() },
  });
  await db
    .update(documents)
    .set({ status: "review", errorMessage: null, approvedAt: null, updatedAt: new Date() })
    .where(eq(documents.id, documentId));
  console.log(`Synthetic review ready: http://localhost:3000/documents/${documentId}/review`);
  await sqlClient.end();
}

void main().catch(async (error) => {
  console.error(error);
  await sqlClient.end();
  process.exitCode = 1;
});
