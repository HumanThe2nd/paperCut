import { z } from "zod";

export const documentTypeSchema = z.enum(["registration", "transfer", "referral", "other"]);
export type DocumentType = z.infer<typeof documentTypeSchema>;

const confidence = z.number().min(0).max(1);
export const sourceAnchorSchema = z.object({
  page: z.number().int().min(1).max(50),
  bbox: z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().min(0).max(1),
    height: z.number().min(0).max(1),
  }),
  text: z.string(),
});
export type SourceAnchor = z.infer<typeof sourceAnchorSchema>;

const modelStringField = z.object({
  value: z.string().nullable(),
  confidence,
  source_anchors: z.array(sourceAnchorSchema).default([]),
});

const patientModelSchema = z.object({
  given_name: modelStringField,
  family_name: modelStringField,
  date_of_birth: modelStringField,
  sex: modelStringField,
  health_card_number: modelStringField,
  mrn: modelStringField,
  phone: modelStringField,
  email: modelStringField,
  address: modelStringField,
  preferred_language: modelStringField,
});

const transferModelSchema = z.object({
  from_organization: modelStringField,
  to_organization: modelStringField,
  reason: modelStringField,
});

const medicationModelSchema = z.object({
  name: modelStringField,
  dose: modelStringField,
  route: modelStringField,
  frequency: modelStringField,
  status: modelStringField,
  start_date: modelStringField,
  end_date: modelStringField,
});

const allergyModelSchema = z.object({
  substance: modelStringField,
  reaction: modelStringField,
  severity: modelStringField,
  clinical_status: modelStringField,
});

const conditionModelSchema = z.object({
  name: modelStringField,
  clinical_status: modelStringField,
  onset_date: modelStringField,
  notes: modelStringField,
});

export const modelExtractionSchema = z.object({
  detected_languages: z.array(z.string()),
  document_type: documentTypeSchema,
  raw_transcription: z.string(),
  patient: patientModelSchema,
  transfer: transferModelSchema,
  medications: z.array(medicationModelSchema),
  allergies: z.array(allergyModelSchema),
  conditions: z.array(conditionModelSchema),
  additional_fields: z.array(
    z.object({
      section: z.string(),
      label: z.string(),
      value: z.string().nullable(),
      language: z.string(),
      confidence,
      source_anchors: z.array(sourceAnchorSchema).default([]),
    }),
  ),
  overall_confidence: confidence,
});

export type ModelExtraction = z.infer<typeof modelExtractionSchema>;

export const reviewedFieldSchema = z.object({
  id: z.string().default(""),
  value: z.string().nullable(),
  originalValue: z.string().nullable(),
  confidence,
  verified: z.boolean(),
  sourceAnchors: z.array(sourceAnchorSchema).default([]),
  modifiedBy: z.enum(["model", "user", "import"]).default("model"),
});

const reviewedAdditionalFieldSchema = z.object({
  id: z.string().default(""),
  section: z.string(),
  label: z.string(),
  value: z.string().nullable(),
  originalValue: z.string().nullable(),
  language: z.string(),
  confidence,
  verified: z.boolean(),
  sourceAnchors: z.array(sourceAnchorSchema).default([]),
  modifiedBy: z.enum(["model", "user", "import"]).default("model"),
});

export const reviewedExtractionSchema = z.object({
  detected_languages: z.array(z.string()),
  document_type: documentTypeSchema,
  raw_transcription: z.string(),
  patient: z.object({
    given_name: reviewedFieldSchema,
    family_name: reviewedFieldSchema,
    date_of_birth: reviewedFieldSchema,
    sex: reviewedFieldSchema,
    health_card_number: reviewedFieldSchema,
    mrn: reviewedFieldSchema,
    phone: reviewedFieldSchema,
    email: reviewedFieldSchema,
    address: reviewedFieldSchema,
    preferred_language: reviewedFieldSchema,
  }),
  transfer: z.object({
    from_organization: reviewedFieldSchema,
    to_organization: reviewedFieldSchema,
    reason: reviewedFieldSchema,
  }),
  medications: z.array(
    z.object({
      name: reviewedFieldSchema,
      dose: reviewedFieldSchema,
      route: reviewedFieldSchema,
      frequency: reviewedFieldSchema,
      status: reviewedFieldSchema,
      start_date: reviewedFieldSchema,
      end_date: reviewedFieldSchema,
    }),
  ),
  allergies: z.array(
    z.object({
      substance: reviewedFieldSchema,
      reaction: reviewedFieldSchema,
      severity: reviewedFieldSchema,
      clinical_status: reviewedFieldSchema,
    }),
  ),
  conditions: z.array(
    z.object({
      name: reviewedFieldSchema,
      clinical_status: reviewedFieldSchema,
      onset_date: reviewedFieldSchema,
      notes: reviewedFieldSchema,
    }),
  ),
  additional_fields: z.array(reviewedAdditionalFieldSchema),
  overall_confidence: confidence,
});

export type ReviewedField = z.infer<typeof reviewedFieldSchema>;
export type ReviewedExtraction = z.infer<typeof reviewedExtractionSchema>;

function fieldId() {
  return globalThis.crypto?.randomUUID?.() ?? `field-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function reviewedField(field: { value: string | null; confidence: number; source_anchors?: SourceAnchor[] }): ReviewedField {
  return {
    id: fieldId(),
    value: field.value,
    originalValue: field.value,
    confidence: field.confidence,
    verified: false,
    sourceAnchors: field.source_anchors ?? [],
    modifiedBy: "model",
  };
}

function mapRecord<T extends Record<string, { value: string | null; confidence: number; source_anchors?: SourceAnchor[] }>>(
  record: T,
): { [K in keyof T]: ReviewedField } {
  return Object.fromEntries(
    Object.entries(record).map(([key, field]) => [key, reviewedField(field)]),
  ) as { [K in keyof T]: ReviewedField };
}

export function normalizeModelExtraction(raw: z.input<typeof modelExtractionSchema>): ReviewedExtraction {
  const input = modelExtractionSchema.parse(raw);
  return reviewedExtractionSchema.parse({
    ...input,
    patient: mapRecord(input.patient),
    transfer: mapRecord(input.transfer),
    medications: input.medications.map(mapRecord),
    allergies: input.allergies.map(mapRecord),
    conditions: input.conditions.map(mapRecord),
    additional_fields: input.additional_fields.map((field) => ({
      id: fieldId(),
      section: field.section,
      label: field.label,
      value: field.value,
      language: field.language,
      confidence: field.confidence,
      originalValue: field.value,
      verified: false,
      sourceAnchors: field.source_anchors ?? [],
      modifiedBy: "model" as const,
    })),
  });
}

export function prepareReviewedExtraction(input: ReviewedExtraction): ReviewedExtraction {
  const parsed = reviewedExtractionSchema.parse(input);
  const visit = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    if ("originalValue" in value && "verified" in value && "value" in value) {
      const field = value as ReviewedField;
      if (!field.id) field.id = fieldId();
      if (field.value !== field.originalValue) {
        field.verified = true;
        field.modifiedBy = "user";
      }
      return;
    }
    Object.values(value).forEach(visit);
  };
  visit(parsed);
  return parsed;
}

export function emptyReviewedField(value: string | null = null): ReviewedField {
  return {
    id: fieldId(),
    value,
    originalValue: null,
    confidence: 1,
    verified: true,
    sourceAnchors: [],
    modifiedBy: "user",
  };
}

export function confidenceBand(value: number) {
  if (value >= 0.9) return "high" as const;
  if (value >= 0.75) return "medium" as const;
  return "low" as const;
}
