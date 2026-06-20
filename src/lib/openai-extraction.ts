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
7. Return only data matching the provided schema.`;

export async function extractHealthcareDocument(
  pagePaths: string[],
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
            { type: "input_text", text: "Extract every page of this healthcare document as one record." },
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
