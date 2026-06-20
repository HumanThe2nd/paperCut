import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, sqlClient } from "@/db";
import { documents, pageBatches, processingJobs } from "@/db/schema";
import { ApiError } from "./api";

export async function enqueueProcessingJob(documentId: string) {
  const active = await db.query.processingJobs.findFirst({
    where: and(eq(processingJobs.documentId, documentId), inArray(processingJobs.status, ["queued", "running"])),
    orderBy: [asc(processingJobs.createdAt)],
  });
  if (active) return active;
  const id = randomUUID();
  await db.insert(processingJobs).values({ id, documentId, status: "queued", stage: "queued" });
  return (await db.query.processingJobs.findFirst({ where: eq(processingJobs.id, id) }))!;
}

export async function latestProcessingJob(documentId: string) {
  return db.query.processingJobs.findFirst({
    where: eq(processingJobs.documentId, documentId),
    orderBy: (table, { desc }) => [desc(table.createdAt)],
  });
}

export async function processingJob(id: string) {
  const job = await db.query.processingJobs.findFirst({ where: eq(processingJobs.id, id) });
  if (!job) throw new ApiError(404, "Processing job not found.", "JOB_NOT_FOUND");
  const batches = await db.query.pageBatches.findMany({
    where: eq(pageBatches.jobId, id),
    orderBy: [asc(pageBatches.startPage)],
  });
  return { job, batches };
}

export async function retryProcessingJob(id: string) {
  const { job } = await processingJob(id);
  if (job.status !== "failed") throw new ApiError(409, "Only failed jobs can be retried.", "JOB_NOT_FAILED");
  await db.transaction(async (tx) => {
    await tx.update(pageBatches).set({ status: "queued", attempts: 0, errorMessage: null, updatedAt: new Date() })
      .where(and(eq(pageBatches.jobId, id), eq(pageBatches.status, "failed")));
    await tx.update(processingJobs).set({
      status: "queued", stage: "queued", errorMessage: null, lockedAt: null,
      progress: 0, attempts: job.attempts + 1, updatedAt: new Date(),
    }).where(eq(processingJobs.id, id));
    await tx.update(documents).set({ status: "queued", errorMessage: null, updatedAt: new Date() })
      .where(eq(documents.id, job.documentId));
  });
}

export async function claimNextJob() {
  const rows = await sqlClient<Array<{ id: string }>>`
    update processing_jobs
    set status = 'running', stage = 'rendering', locked_at = now(), started_at = coalesce(started_at, now()), updated_at = now()
    where id = (
      select id from processing_jobs
      where status = 'queued'
      order by created_at
      for update skip locked
      limit 1
    )
    returning id
  `;
  return rows[0]?.id ?? null;
}

export function publicJob(job: typeof processingJobs.$inferSelect, batches: Array<typeof pageBatches.$inferSelect> = []) {
  return {
    id: job.id,
    document_id: job.documentId,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    total_units: job.totalUnits,
    error_message: job.errorMessage,
    batches: batches.map((batch) => ({
      id: batch.id, start_page: batch.startPage, end_page: batch.endPage,
      status: batch.status, attempts: batch.attempts, error_message: batch.errorMessage,
    })),
    created_at: job.createdAt.toISOString(),
    updated_at: job.updatedAt.toISOString(),
  };
}
