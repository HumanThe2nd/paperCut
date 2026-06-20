import { describe, expect, it } from "vitest";
import { buildHl7, parseHl7Segments } from "./hl7";
import { syntheticExtraction } from "@/test/fixtures";

describe("HL7 v2 export", () => {
  it("uses a transfer event and preserves every clinical section", () => {
    const parsed = parseHl7Segments(buildHl7(syntheticExtraction()));
    const msh = parsed.find((segment) => segment.name === "MSH");
    expect(msh?.fields.join("|")).toContain("ADT^A02");
    expect(parsed.map((segment) => segment.name)).toEqual(
      expect.arrayContaining(["MSH", "EVN", "PID", "PV1", "AL1", "DG1", "OBX"]),
    );
    expect(parsed.filter((segment) => segment.name === "OBX").length).toBeGreaterThanOrEqual(2);
  });
});
