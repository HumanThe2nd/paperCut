import { describe, expect, it } from "vitest";
import { confidenceBand, prepareReviewedExtraction } from "./extraction-schema";
import { syntheticExtraction } from "@/test/fixtures";

describe("review extraction", () => {
  it("preserves the model value and confidence", () => {
    const extraction = syntheticExtraction();
    expect(extraction.patient.given_name.originalValue).toBe("Amélie");
    expect(extraction.patient.given_name.confidence).toBe(0.96);
    expect(extraction.patient.given_name.verified).toBe(false);
  });

  it("marks edited values as verified", () => {
    const extraction = syntheticExtraction();
    extraction.patient.given_name.value = "Amelie";
    expect(prepareReviewedExtraction(extraction).patient.given_name.verified).toBe(true);
    expect(prepareReviewedExtraction(extraction).patient.given_name.modifiedBy).toBe("user");
  });

  it("uses clinically visible confidence bands", () => {
    expect(confidenceBand(0.9)).toBe("high");
    expect(confidenceBand(0.89)).toBe("medium");
    expect(confidenceBand(0.74)).toBe("low");
  });
});
