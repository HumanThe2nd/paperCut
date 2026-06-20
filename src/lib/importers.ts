import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { documents, integrationEvents } from "@/db/schema";
import { insertExtraction, upsertFhir } from "./documents";
import { emptyReviewedField, reviewedExtractionSchema, type ReviewedExtraction, type ReviewedField } from "./extraction-schema";
import { buildFhirBundle, type FhirBundle } from "./fhir";
import { parseHl7Segments } from "./hl7";
import { ApiError } from "./api";

function imported(value: unknown): ReviewedField {
  return { ...emptyReviewedField(typeof value === "string" && value.trim() ? value.trim() : null), modifiedBy: "import" };
}

function baseExtraction(): ReviewedExtraction {
  const f = () => imported(null);
  return {
    detected_languages: [], document_type: "other", raw_transcription: "",
    patient: {
      given_name: f(), family_name: f(), date_of_birth: f(), sex: f(), health_card_number: f(),
      mrn: f(), phone: f(), email: f(), address: f(), preferred_language: f(),
    },
    transfer: { from_organization: f(), to_organization: f(), reason: f() },
    medications: [], allergies: [], conditions: [], additional_fields: [], overall_confidence: 1,
  };
}

function text(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "text" in value && typeof value.text === "string") return value.text;
  return null;
}

export function importFhirBundle(input: unknown): ReviewedExtraction {
  if (!input || typeof input !== "object" || (input as { resourceType?: unknown }).resourceType !== "Bundle") {
    throw new ApiError(422, "FHIR import requires an R4 Bundle resource.", "INVALID_FHIR_BUNDLE");
  }
  const bundle = input as { entry?: Array<{ resource?: Record<string, unknown> }> };
  if (!Array.isArray(bundle.entry)) throw new ApiError(422, "FHIR Bundle.entry must be an array.", "INVALID_FHIR_BUNDLE");
  const data = baseExtraction();
  for (const entry of bundle.entry) {
    const resource = entry.resource;
    if (!resource || typeof resource.resourceType !== "string") continue;
    if (resource.resourceType === "Patient") {
      const name = Array.isArray(resource.name) ? resource.name[0] as { family?: string; given?: string[] } : undefined;
      data.patient.family_name = imported(name?.family);
      data.patient.given_name = imported(name?.given?.join(" "));
      data.patient.date_of_birth = imported(resource.birthDate);
      data.patient.sex = imported(resource.gender);
      const identifiers = Array.isArray(resource.identifier) ? resource.identifier as Array<{ system?: string; value?: string }> : [];
      data.patient.health_card_number = imported(identifiers.find((item) => item.system?.includes("health-card"))?.value);
      data.patient.mrn = imported(identifiers.find((item) => item.system?.includes("mrn"))?.value);
      const telecom = Array.isArray(resource.telecom) ? resource.telecom as Array<{ system?: string; value?: string }> : [];
      data.patient.phone = imported(telecom.find((item) => item.system === "phone")?.value);
      data.patient.email = imported(telecom.find((item) => item.system === "email")?.value);
      const address = Array.isArray(resource.address) ? resource.address[0] as { text?: string } : undefined;
      data.patient.address = imported(address?.text);
    } else if (resource.resourceType === "Organization") {
      if (!data.transfer.from_organization.value) data.transfer.from_organization = imported(resource.name);
      else data.transfer.to_organization = imported(resource.name);
    } else if (resource.resourceType === "MedicationStatement") {
      const med = resource.medicationCodeableConcept as { text?: string } | undefined;
      const dosage = Array.isArray(resource.dosage) ? resource.dosage[0] as { text?: string; route?: { text?: string } } : undefined;
      data.medications.push({
        name: imported(med?.text), dose: imported(dosage?.text), route: imported(dosage?.route?.text), frequency: imported(null),
        status: imported(resource.status), start_date: imported((resource.effectivePeriod as { start?: string } | undefined)?.start),
        end_date: imported((resource.effectivePeriod as { end?: string } | undefined)?.end),
      });
    } else if (resource.resourceType === "AllergyIntolerance") {
      const reaction = Array.isArray(resource.reaction) ? resource.reaction[0] as { manifestation?: Array<{ text?: string }> } : undefined;
      data.allergies.push({
        substance: imported(text(resource.code)), reaction: imported(reaction?.manifestation?.[0]?.text),
        severity: imported(resource.criticality), clinical_status: imported(text(resource.clinicalStatus)),
      });
    } else if (resource.resourceType === "Condition") {
      const notes = Array.isArray(resource.note) ? resource.note as Array<{ text?: string }> : [];
      data.conditions.push({
        name: imported(text(resource.code)), clinical_status: imported(text(resource.clinicalStatus)),
        onset_date: imported(resource.onsetDateTime), notes: imported(notes.map((item) => item.text).filter(Boolean).join("; ")),
      });
    } else if (resource.resourceType === "Task") {
      data.transfer.reason = imported(resource.description);
    }
  }
  data.raw_transcription = JSON.stringify(input, null, 2);
  return reviewedExtractionSchema.parse(data);
}

export function importHl7Message(message: string): ReviewedExtraction {
  if (!message.trim()) throw new ApiError(422, "HL7 message is empty.", "INVALID_HL7");
  let segments: ReturnType<typeof parseHl7Segments>;
  try { segments = parseHl7Segments(message).map((segment) => ({
    ...segment,
    fields: segment.fields.map((field) => field
      .replaceAll("\\F\\", "|").replaceAll("\\S\\", "^").replaceAll("\\R\\", "~")
      .replaceAll("\\T\\", "&").replaceAll("\\E\\", "\\").replaceAll("\\.br\\", "\n")),
  })); }
  catch { throw new ApiError(422, "HL7 v2.5.1 message could not be parsed.", "INVALID_HL7"); }
  const data = baseExtraction();
  const msh = segments.find((item) => item.name === "MSH");
  const messageType = msh?.fields[7] ?? "";
  data.document_type = messageType.includes("A02") ? "transfer" : messageType.includes("I12") ? "referral" : messageType.includes("A04") ? "registration" : "other";
  const pid = segments.find((item) => item.name === "PID");
  if (pid) {
    const [family, given] = (pid.fields[4] ?? "").split("^");
    data.patient.family_name = imported(family); data.patient.given_name = imported(given);
    data.patient.date_of_birth = imported(pid.fields[6]); data.patient.sex = imported(pid.fields[7]);
    data.patient.address = imported(pid.fields[10]);
    const [phone, email] = (pid.fields[12] ?? "").split("~");
    data.patient.phone = imported(phone); data.patient.email = imported(email);
    data.patient.preferred_language = imported(pid.fields[14]);
    const identifiers = (pid.fields[2] ?? "").split("~");
    data.patient.health_card_number = imported(identifiers.find((item) => item.includes("^HC"))?.split("^")[0]);
    data.patient.mrn = imported(identifiers.find((item) => item.includes("^MR"))?.split("^")[0]);
  }
  const pv1 = segments.find((item) => item.name === "PV1");
  if (pv1) { data.transfer.to_organization = imported(pv1.fields[2]); data.transfer.reason = imported(pv1.fields[9]); }
  for (const segment of segments.filter((item) => item.name === "AL1")) {
    data.allergies.push({ substance: imported(segment.fields[2]), severity: imported(segment.fields[3]), reaction: imported(segment.fields[4]), clinical_status: imported("active") });
  }
  for (const segment of segments.filter((item) => item.name === "DG1")) {
    data.conditions.push({ name: imported(segment.fields[2]), onset_date: imported(segment.fields[4]), clinical_status: imported(segment.fields[6]), notes: imported(null) });
  }
  for (const segment of segments.filter((item) => item.name === "OBX")) {
    if ((segment.fields[2] ?? "").includes("MEDHX")) {
      const [name, dose, route, frequency, status, start, end] = (segment.fields[4] ?? "").split("; ");
      data.medications.push({ name: imported(name), dose: imported(dose), route: imported(route), frequency: imported(frequency), status: imported(status), start_date: imported(start), end_date: imported(end) });
    } else {
      const [sectionLabel, label = "Imported observation"] = (segment.fields[2] ?? "Other.Imported observation").split("^");
      const [section = "Other"] = sectionLabel.split(".");
      data.additional_fields.push({ id: randomUUID(), section, label, value: segment.fields[4] ?? null, originalValue: segment.fields[4] ?? null, language: "", confidence: 1, verified: true, sourceAnchors: [], modifiedBy: "import" });
    }
  }
  data.raw_transcription = message;
  return reviewedExtractionSchema.parse(data);
}

export async function persistImport(format: "fhir" | "hl7", payload: string, data: ReviewedExtraction) {
  const id = randomUUID();
  const filename = `EMR-${format.toUpperCase()}-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  await db.insert(documents).values({ id, filename, filepath: "", mime: format === "fhir" ? "application/fhir+json" : "application/hl7-v2", pageCount: 0, status: "review" });
  await insertExtraction(id, `emr-${format}-import`, data);
  const bundle = buildFhirBundle(id, filename, data, "awaiting-review");
  await upsertFhir(id, bundle);
  await db.insert(integrationEvents).values({ id: randomUUID(), documentId: id, direction: "inbound", format, status: "completed", payload });
  return { documentId: id, bundle };
}

export function asFhirBundle(value: unknown) { return value as FhirBundle; }
