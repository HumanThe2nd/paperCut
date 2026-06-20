import {
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey(),
    filename: text("filename").notNull(),
    filepath: text("filepath").notNull(),
    mime: text("mime").notNull(),
    pageCount: integer("page_count").notNull().default(0),
    status: text("status").notNull().default("uploaded"),
    errorMessage: text("error_message"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("documents_status_idx").on(table.status)],
);

export const extractions = pgTable(
  "extractions",
  {
    id: uuid("id").primaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    model: text("model").notNull(),
    rawText: text("raw_text").notNull(),
    data: jsonb("data").notNull(),
    overallConfidence: numeric("overall_confidence", { precision: 4, scale: 3 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("extractions_document_idx").on(table.documentId, table.createdAt)],
);

export const fhirResources = pgTable(
  "fhir_resources",
  {
    id: uuid("id").primaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    resourceType: text("resource_type").notNull(),
    resource: jsonb("resource").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("fhir_document_type_unique").on(table.documentId, table.resourceType)],
);

export const exportsTable = pgTable(
  "exports",
  {
    id: uuid("id").primaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    format: text("format").notNull(),
    filepath: text("filepath").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("exports_document_format_unique").on(table.documentId, table.format)],
);

export const processingJobs = pgTable(
  "processing_jobs",
  {
    id: uuid("id").primaryKey(),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("queued"),
    stage: text("stage").notNull().default("queued"),
    progress: integer("progress").notNull().default(0),
    totalUnits: integer("total_units").notNull().default(1),
    attempts: integer("attempts").notNull().default(0),
    errorMessage: text("error_message"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("processing_jobs_status_idx").on(table.status, table.createdAt),
    index("processing_jobs_document_idx").on(table.documentId, table.createdAt),
  ],
);

export const pageBatches = pgTable(
  "page_batches",
  {
    id: uuid("id").primaryKey(),
    jobId: uuid("job_id").notNull().references(() => processingJobs.id, { onDelete: "cascade" }),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    startPage: integer("start_page").notNull(),
    endPage: integer("end_page").notNull(),
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    result: jsonb("result"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("page_batches_job_idx").on(table.jobId, table.startPage)],
);

export const extractionRevisions = pgTable(
  "extraction_revisions",
  {
    id: uuid("id").primaryKey(),
    extractionId: uuid("extraction_id").notNull().references(() => extractions.id, { onDelete: "cascade" }),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    reason: text("reason").notNull().default("autosave"),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("extraction_revisions_document_idx").on(table.documentId, table.createdAt)],
);

export const integrationEvents = pgTable(
  "integration_events",
  {
    id: uuid("id").primaryKey(),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    direction: text("direction").notNull(),
    format: text("format").notNull(),
    status: text("status").notNull(),
    payload: text("payload").notNull(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("integration_events_document_idx").on(table.documentId, table.createdAt)],
);

export type DocumentRow = typeof documents.$inferSelect;
export type ExtractionRow = typeof extractions.$inferSelect;
