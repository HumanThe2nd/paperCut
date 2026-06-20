import { describe, expect, it } from "vitest";
import { mergeExtractions } from "./openai-extraction";
import { syntheticExtraction } from "@/test/fixtures";

describe("page batch merging", () => {
  it("chooses higher-confidence scalar fields and preserves clinical arrays", () => {
    const first = syntheticExtraction();
    first.patient.given_name.confidence = 0.4;
    const second = syntheticExtraction();
    second.patient.given_name.value = "Amelie";
    second.patient.given_name.confidence = 0.98;
    second.medications[0].name.value = "Ramipril";
    const merged = mergeExtractions([first, second]);
    expect(merged.patient.given_name.value).toBe("Amelie");
    expect(merged.medications.map((item) => item.name.value)).toEqual(["Metformin", "Ramipril"]);
    expect(merged.raw_transcription).toContain("SYNTHETIC TEST RECORD");
  });
});
