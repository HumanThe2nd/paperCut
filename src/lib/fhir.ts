import { randomUUID } from "node:crypto";
import type { DocumentType, ReviewedExtraction, ReviewedField } from "./extraction-schema";

export type FhirBundle = {
  resourceType: "Bundle";
  id: string;
  type: "collection";
  timestamp: string;
  entry: Array<{ fullUrl: string; resource: Record<string, unknown> }>;
};

function value(field: ReviewedField) {
  const result = field.value?.trim();
  return result || undefined;
}

function urn(id: string) {
  return `urn:uuid:${id}`;
}

function gender(input?: string) {
  if (!input) return undefined;
  const normalized = input.toLowerCase();
  if (["male", "m", "masculin", "homme"].includes(normalized)) return "male";
  if (["female", "f", "féminin", "femme"].includes(normalized)) return "female";
  if (["other", "autre", "non-binary", "non-binaire"].includes(normalized)) return "other";
  return "unknown";
}

function taskCode(documentType: DocumentType) {
  return {
    coding: [
      {
        system: "https://papercut.local/fhir/task-code",
        code: documentType,
        display: documentType[0].toUpperCase() + documentType.slice(1),
      },
    ],
    text: documentType,
  };
}

function clean<T extends Record<string, unknown>>(record: T): T {
  return Object.fromEntries(
    Object.entries(record).filter(([, item]) => item !== undefined && item !== null),
  ) as T;
}

export function buildFhirBundle(
  documentId: string,
  filename: string,
  extraction: ReviewedExtraction,
  approval: "awaiting-review" | "approved",
): FhirBundle {
  const patientId = documentId;
  const patientRef = { reference: urn(patientId) };
  const identifiers = [
    value(extraction.patient.health_card_number)
      ? {
          system: "https://papercut.local/identifier/health-card",
          value: value(extraction.patient.health_card_number),
        }
      : undefined,
    value(extraction.patient.mrn)
      ? { system: "https://papercut.local/identifier/mrn", value: value(extraction.patient.mrn) }
      : undefined,
  ].filter(Boolean);
  const telecom = [
    value(extraction.patient.phone)
      ? { system: "phone", value: value(extraction.patient.phone), use: "home" }
      : undefined,
    value(extraction.patient.email)
      ? { system: "email", value: value(extraction.patient.email), use: "home" }
      : undefined,
  ].filter(Boolean);

  const patient = clean({
    resourceType: "Patient",
    id: patientId,
    identifier: identifiers.length ? identifiers : undefined,
    name:
      value(extraction.patient.given_name) || value(extraction.patient.family_name)
        ? [
            clean({
              use: "official",
              family: value(extraction.patient.family_name),
              given: value(extraction.patient.given_name)
                ? [value(extraction.patient.given_name)]
                : undefined,
            }),
          ]
        : undefined,
    telecom: telecom.length ? telecom : undefined,
    gender: gender(value(extraction.patient.sex)),
    birthDate: value(extraction.patient.date_of_birth),
    address: value(extraction.patient.address)
      ? [{ use: "home", text: value(extraction.patient.address) }]
      : undefined,
    communication: value(extraction.patient.preferred_language)
      ? [
          {
            language: { text: value(extraction.patient.preferred_language) },
            preferred: true,
          },
        ]
      : undefined,
  });

  const entries: FhirBundle["entry"] = [{ fullUrl: urn(patientId), resource: patient }];
  let requester: { reference: string } | undefined;
  let owner: { reference: string } | undefined;

  const fromOrganization = value(extraction.transfer.from_organization);
  if (fromOrganization) {
    const id = randomUUID();
    entries.push({ fullUrl: urn(id), resource: { resourceType: "Organization", id, name: fromOrganization } });
    requester = { reference: urn(id) };
  }
  const toOrganization = value(extraction.transfer.to_organization);
  if (toOrganization) {
    const id = randomUUID();
    entries.push({ fullUrl: urn(id), resource: { resourceType: "Organization", id, name: toOrganization } });
    owner = { reference: urn(id) };
  }

  const clinicalReferences: Array<{ type: { text: string }; valueReference: { reference: string } }> = [];
  for (const medication of extraction.medications) {
    const name = value(medication.name);
    if (!name) continue;
    const id = randomUUID();
    const statusText = value(medication.status)?.toLowerCase();
    const allowedStatuses = new Set([
      "active",
      "completed",
      "entered-in-error",
      "intended",
      "stopped",
      "on-hold",
      "unknown",
      "not-taken",
    ]);
    const resource = clean({
      resourceType: "MedicationStatement",
      id,
      status: statusText && allowedStatuses.has(statusText) ? statusText : "unknown",
      medicationCodeableConcept: { text: name },
      subject: patientRef,
      effectivePeriod:
        value(medication.start_date) || value(medication.end_date)
          ? clean({ start: value(medication.start_date), end: value(medication.end_date) })
          : undefined,
      dosage: [
        clean({
          text: [value(medication.dose), value(medication.route), value(medication.frequency)]
            .filter(Boolean)
            .join(" · ") || undefined,
          route: value(medication.route) ? { text: value(medication.route) } : undefined,
        }),
      ],
    });
    entries.push({ fullUrl: urn(id), resource });
    clinicalReferences.push({ type: { text: "Medication" }, valueReference: { reference: urn(id) } });
  }

  for (const allergy of extraction.allergies) {
    const substance = value(allergy.substance);
    if (!substance) continue;
    const id = randomUUID();
    const resource = clean({
      resourceType: "AllergyIntolerance",
      id,
      patient: patientRef,
      code: { text: substance },
      clinicalStatus: value(allergy.clinical_status)
        ? { text: value(allergy.clinical_status) }
        : undefined,
      criticality: ["low", "high", "unable-to-assess"].includes(
        value(allergy.severity)?.toLowerCase() ?? "",
      )
        ? value(allergy.severity)?.toLowerCase()
        : undefined,
      reaction: value(allergy.reaction)
        ? [{ manifestation: [{ text: value(allergy.reaction) }] }]
        : undefined,
    });
    entries.push({ fullUrl: urn(id), resource });
    clinicalReferences.push({ type: { text: "Allergy" }, valueReference: { reference: urn(id) } });
  }

  for (const condition of extraction.conditions) {
    const name = value(condition.name);
    if (!name) continue;
    const id = randomUUID();
    const resource = clean({
      resourceType: "Condition",
      id,
      subject: patientRef,
      code: { text: name },
      clinicalStatus: value(condition.clinical_status)
        ? { text: value(condition.clinical_status) }
        : undefined,
      onsetDateTime: value(condition.onset_date),
      note: value(condition.notes) ? [{ text: value(condition.notes) }] : undefined,
    });
    entries.push({ fullUrl: urn(id), resource });
    clinicalReferences.push({ type: { text: "Condition" }, valueReference: { reference: urn(id) } });
  }

  const taskId = randomUUID();
  const notes = extraction.additional_fields
    .filter((field) => field.value)
    .map((field) => ({ text: `${field.section}: ${field.label} = ${field.value}` }));
  const task = clean({
    resourceType: "Task",
    id: taskId,
    status: "requested",
    intent: "order",
    code: taskCode(extraction.document_type),
    businessStatus: {
      coding: [
        {
          system: "https://papercut.local/fhir/task-business-status",
          code: approval,
          display: approval === "approved" ? "Approved" : "Awaiting review",
        },
      ],
      text: approval,
    },
    description: `${extraction.document_type} workflow extracted from ${filename}`,
    focus: patientRef,
    for: patientRef,
    requester,
    owner,
    authoredOn: new Date().toISOString(),
    note: notes.length ? notes : undefined,
    output: clinicalReferences.length ? clinicalReferences : undefined,
  });
  entries.push({ fullUrl: urn(taskId), resource: task });

  return {
    resourceType: "Bundle",
    id: randomUUID(),
    type: "collection",
    timestamp: new Date().toISOString(),
    entry: entries,
  };
}

export function unresolvedFhirReferences(bundle: FhirBundle) {
  const urls = new Set(bundle.entry.map((entry) => entry.fullUrl));
  const references: string[] = [];
  const visit = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if ("reference" in value && typeof (value as { reference?: unknown }).reference === "string") {
      references.push((value as { reference: string }).reference);
    }
    Object.values(value).forEach(visit);
  };
  bundle.entry.forEach((entry) => visit(entry.resource));
  return references.filter((reference) => reference.startsWith("urn:uuid:") && !urls.has(reference));
}
