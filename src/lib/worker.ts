import "server-only";
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { documents, pageBatches, processingJobs } from "@/db/schema";
import { insertExtraction, requireDocument, upsertFhir } from "./documents";
import { reviewedExtractionSchema, type ReviewedExtraction } from "./extraction-schema";
import { buildFhirBundle } from "./fhir";
import { claimNextJob } from "./jobs";
import { extractHealthcareDocument, mergeExtractions } from "./openai-extraction";
import { listPagePaths, renderStoredDocument, type SupportedFile } from "./storage";

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function supportedType(document: { mime: string; filepath: string }): SupportedFile {
  if (document.mime === "application/pdf") return { mime: "application/pdf", extension: "pdf" };
  if (document.mime === "image/png") return { mime: "image/png", extension: "png" };
  if (document.mime === "image/jpeg") return { mime: "image/jpeg", extension: "jpg" };
  return { mime: "image/webp", extension: "webp" };
}

async function updateJob(id: string, values: Partial<typeof processingJobs.$inferInsert>) {
  await db.update(processingJobs).set({ ...values, updatedAt: new Date() }).where(eq(processingJobs.id, id));
}

async function runBatch(batch: typeof pageBatches.$inferSelect, pagePaths: string[]) {
  for (let attempt = batch.attempts + 1; attempt <= 3; attempt += 1) {
    try {
      await db.update(pageBatches).set({ status: "running", attempts: attempt, errorMessage: null, updatedAt: new Date() })
        .where(eq(pageBatches.id, batch.id));
      const numbers = Array.from({ length: batch.endPage - batch.startPage + 1 }, (_, index) => batch.startPage + index);
      const result = await extractHealthcareDocument(
        pagePaths.slice(batch.startPage - 1, batch.endPage),
        numbers,
      );
      await db.update(pageBatches).set({ status: "completed", result: result.data, errorMessage: null, updatedAt: new Date() })
        .where(eq(pageBatches.id, batch.id));
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Batch extraction failed.";
      await db.update(pageBatches).set({ status: attempt === 3 ? "failed" : "queued", errorMessage: message, updatedAt: new Date() })
        .where(eq(pageBatches.id, batch.id));
      if (attempt === 3) throw error;
      await sleep(500 * 2 ** (attempt - 1));
    }
  }
}

export async function processJob(jobId: string) {
  const job = await db.query.processingJobs.findFirst({ where: eq(processingJobs.id, jobId) });
  if (!job) return;
  const document = await requireDocument(job.documentId);
  try {
    await db.update(documents).set({ status: "rendering", errorMessage: null, updatedAt: new Date() })
      .where(eq(documents.id, document.id));
    await updateJob(jobId, { stage: "rendering", progress: 2 });
    const rendered = await renderStoredDocument(document.id, document.filepath, supportedType(document));
    await db.update(documents).set({ pageCount: rendered.pageCount, status: "extracting", updatedAt: new Date() })
      .where(eq(documents.id, document.id));
    const paths = await listPagePaths(document.id);
    let batches = await db.query.pageBatches.findMany({ where: eq(pageBatches.jobId, jobId), orderBy: [asc(pageBatches.startPage)] });
    if (!batches.length) {
      const values = [];
      for (let start = 1; start <= paths.length; start += 4) {
        values.push({
          id: randomUUID(), jobId, documentId: document.id, startPage: start,
          endPage: Math.min(paths.length, start + 3), status: "queued",
        });
      }
      await db.insert(pageBatches).values(values);
      batches = await db.query.pageBatches.findMany({ where: eq(pageBatches.jobId, jobId), orderBy: [asc(pageBatches.startPage)] });
    }
    await updateJob(jobId, { stage: "extracting", progress: 10, totalUnits: batches.length });
    const pending = batches.filter((batch) => batch.status !== "completed");
    for (let index = 0; index < pending.length; index += 2) {
      await Promise.all(pending.slice(index, index + 2).map((batch) => runBatch(batch, paths)));
      const complete = Math.min(batches.length, batches.length - pending.length + index + 2);
      await updateJob(jobId, { progress: 10 + Math.round((complete / batches.length) * 80) });
    }
    await updateJob(jobId, { stage: "merging", progress: 92 });
    const completed = await db.query.pageBatches.findMany({ where: eq(pageBatches.jobId, jobId), orderBy: [asc(pageBatches.startPage)] });
    const parts = completed.map((batch) => reviewedExtractionSchema.parse(batch.result)) as ReviewedExtraction[];
    const extraction = mergeExtractions(parts);
    await insertExtraction(document.id, process.env.OPENAI_VISION_MODEL ?? "gpt-5.5", extraction);
    await upsertFhir(document.id, buildFhirBundle(document.id, document.filename, extraction, "awaiting-review"));
    await db.update(documents).set({ status: "review", errorMessage: null, approvedAt: null, updatedAt: new Date() })
      .where(eq(documents.id, document.id));
    await updateJob(jobId, { status: "completed", stage: "completed", progress: 100, lockedAt: null, completedAt: new Date() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Document processing failed.";
    await db.update(documents).set({ status: "failed", errorMessage: message, updatedAt: new Date() }).where(eq(documents.id, document.id));
    await updateJob(jobId, { status: "failed", stage: "failed", errorMessage: message, lockedAt: null });
  }
}

export async function runWorker(options: { once?: boolean } = {}) {
  const poll = Number(process.env.WORKER_POLL_MS ?? 1500);
  do {
    const id = await claimNextJob();
    if (id) await processJob(id);
    else if (!options.once) await sleep(poll);
  } while (!options.once);
}
