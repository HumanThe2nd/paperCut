import { describe, expect, it } from "vitest";
import { buildFhirBundle } from "./fhir";
import { buildHl7 } from "./hl7";
import { importFhirBundle, importHl7Message } from "./importers";
import { syntheticExtraction } from "@/test/fixtures";

describe("EMR interoperability imports", () => {
  it("round-trips supported FHIR R4 clinical resources", () => {
    const bundle = buildFhirBundle("11111111-1111-4111-8111-111111111111", "fixture.pdf", syntheticExtraction(), "approved");
    const imported = importFhirBundle(bundle);
    expect(imported.patient.family_name.value).toBe("Tremblay");
    expect(imported.medications[0].name.value).toBe("Metformin");
    expect(imported.allergies[0].substance.value).toBe("pénicilline");
    expect(imported.conditions[0].name.value).toBe("Diabète type 2");
    expect(imported.patient.family_name.modifiedBy).toBe("import");
  });

  it("round-trips supported HL7 v2.5.1 segments", () => {
    const imported = importHl7Message(buildHl7(syntheticExtraction()));
    expect(imported.document_type).toBe("transfer");
    expect(imported.patient.family_name.value).toBe("Tremblay");
    expect(imported.allergies[0].substance.value).toBe("pénicilline");
    expect(imported.conditions[0].name.value).toBe("Diabète type 2");
    expect(imported.medications[0].name.value).toBe("Metformin");
  });
});
