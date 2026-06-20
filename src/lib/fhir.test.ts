import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Ajv from "ajv6";
import draft6MetaSchema from "ajv6/lib/refs/json-schema-draft-06.json";
import { buildFhirBundle, unresolvedFhirReferences } from "./fhir";
import { syntheticExtraction } from "@/test/fixtures";

describe("FHIR bundle", () => {
  it("contains patient, workflow, organizations, and typed clinical resources", () => {
    const bundle = buildFhirBundle(
      "11111111-1111-4111-8111-111111111111",
      "synthetic-transfer.pdf",
      syntheticExtraction(),
      "approved",
    );
    const types = bundle.entry.map((entry) => entry.resource.resourceType);
    expect(types).toContain("Patient");
    expect(types).toContain("Task");
    expect(types).toContain("Organization");
    expect(types).toContain("MedicationStatement");
    expect(types).toContain("AllergyIntolerance");
    expect(types).toContain("Condition");
    expect(unresolvedFhirReferences(bundle)).toEqual([]);
    const task = bundle.entry.find((entry) => entry.resource.resourceType === "Task")?.resource;
    expect(task?.status).toBe("requested");
    expect(task?.intent).toBe("order");
  });

  it("passes the official FHIR R4 JSON schema", async () => {
    const schema = JSON.parse(
      await readFile(path.resolve(process.cwd(), "src/test/schemas/fhir.schema.json"), "utf8"),
    );
    const ajv = new Ajv({ schemaId: "auto", format: false });
    ajv.addMetaSchema(draft6MetaSchema);
    const validate = ajv.compile(schema);
    const bundle = buildFhirBundle(
      "11111111-1111-4111-8111-111111111111",
      "synthetic-transfer.pdf",
      syntheticExtraction(),
      "approved",
    );
    expect(validate(bundle), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });
});
