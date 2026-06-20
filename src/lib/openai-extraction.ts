import "server-only";
import { readFile } from "node:fs/promises";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import {
  modelExtractionSchema,
  normalizeModelExtraction,
  type ReviewedExtraction,
} from "./extraction-schema";
import { ApiError } from "./api";

const SYSTEM_PROMPT = `You are a meticulous clinical data extraction assistant. You receive images of a healthcare document, which may be typed or handwritten, in English or French (sometimes mixed). Transcribe the document faithfully, then extract structured data.

Rules:
1. Never guess or fabricate. If a value is missing or illegible, use null and lower the confidence.
2. Preserve values in their original language. Do not translate names, addresses, medications, allergies, conditions, or clinical text.
3. Map recognized identity and transfer fields to the canonical sections.
4. Extract medications, allergies, and conditions into their typed arrays.
5. Put every other labeled value into additional_fields, including its source section and language. Never silently omit a labeled field.
6. Give every value a confidence from 0 to 1. Dates should use YYYY-MM-DD only when the source supports an unambiguous date.
7. For every non-null value, include one or more source_anchors. Page numbers must use the actual page labels supplied with the images. Bounding boxes use normalized 0-to-1 x, y, width, and height coordinates and must tightly surround the source handwriting or text.
8. Handwriting that cannot be read confidently must remain literal or null; do not infer a clinically plausible replacement.
9. Return only data matching the provided schema.`;

export async function extractHealthcareDocument(
  pagePaths: string[],
  pageNumbers = pagePaths.map((_, index) => index + 1),
): Promise<{ data: ReviewedExtraction; model: string }> {
  if (!process.env.OPENAI_API_KEY) {
    throw new ApiError(
      503,
      "OPENAI_API_KEY is not configured. Add it to .env.local and retry.",
      "OPENAI_NOT_CONFIGURED",
    );
  }
  if (pagePaths.length === 0) {
    throw new ApiError(422, "No document pages are available for extraction.", "NO_PAGES");
  }

  const model = process.env.OPENAI_VISION_MODEL ?? "gpt-5.5";
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const imageContent = await Promise.all(
    pagePaths.map(async (filepath) => ({
      type: "input_image" as const,
      image_url: `data:image/png;base64,${(await readFile(filepath)).toString("base64")}`,
      detail: "high" as const,
    })),
  );

  try {
    const response = await client.responses.parse({
      model,
      input: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: `Extract these healthcare-document pages as one partial record. The images correspond, in order, to actual document pages: ${pageNumbers.join(", ")}. Stop after faithfully extracting visible content from only these pages.`,
            },
            ...imageContent,
          ],
        },
      ],
      text: { format: zodTextFormat(modelExtractionSchema, "healthcare_document_extraction") },
      max_output_tokens: 24000,
    });
    if (!response.output_parsed) {
      throw new ApiError(502, "The model did not return a structured extraction.", "EMPTY_EXTRACTION");
    }
    const parsed = modelExtractionSchema.parse(response.output_parsed);
    return { data: normalizeModelExtraction(parsed), model };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const message = error instanceof Error ? error.message : "OpenAI extraction failed.";
    throw new ApiError(502, message, "OPENAI_EXTRACTION_FAILED");
  }
}

function bestField(fields: ReviewedExtraction["patient"]["given_name"][]) {
  return fields.reduce((best, field) => {
    if (!best.value && field.value) return field;
    if (field.value && field.confidence > best.confidence) return field;
    return best;
  });
}

function mergeRecord<T extends Record<string, ReviewedExtraction["patient"]["given_name"]>>(records: T[]): T {
  return Object.fromEntries(
    Object.keys(records[0]).map((key) => [key, bestField(records.map((record) => record[key]))]),
  ) as T;
}

function dedupe<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const value = key(item).trim().toLowerCase();
    if (!value || !seen.has(value)) {
      if (value) seen.add(value);
      return true;
    }
    return false;
  });
}

export function mergeExtractions(parts: ReviewedExtraction[]): ReviewedExtraction {
  if (!parts.length) throw new ApiError(422, "No extraction batches were produced.", "NO_BATCH_RESULTS");
  const languages = [...new Set(parts.flatMap((part) => part.detected_languages))];
  const documentType = parts.find((part) => part.document_type !== "other")?.document_type ?? "other";
  const medications = dedupe(parts.flatMap((part) => part.medications), (item) => item.name.value ?? "");
  const allergies = dedupe(parts.flatMap((part) => part.allergies), (item) => item.substance.value ?? "");
  const conditions = dedupe(parts.flatMap((part) => part.conditions), (item) => item.name.value ?? "");
  const additional = dedupe(
    parts.flatMap((part) => part.additional_fields),
    (item) => `${item.section}|${item.label}|${item.value ?? ""}`,
  );
  return {
    detected_languages: languages,
    document_type: documentType,
    raw_transcription: parts.map((part) => part.raw_transcription.trim()).filter(Boolean).join("\n\n"),
    patient: mergeRecord(parts.map((part) => part.patient)),
    transfer: mergeRecord(parts.map((part) => part.transfer)),
    medications,
    allergies,
    conditions,
    additional_fields: additional,
    overall_confidence: parts.reduce((sum, part) => sum + part.overall_confidence, 0) / parts.length,
  };
}
