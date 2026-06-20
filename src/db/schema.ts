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

export type DocumentRow = typeof documents.$inferSelect;
export type ExtractionRow = typeof extractions.$inferSelect;
