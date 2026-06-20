import { randomUUID } from "node:crypto";
import { Parser } from "simple-hl7";
import type { DocumentType, ReviewedExtraction, ReviewedField } from "./extraction-schema";

function v(field: ReviewedField) {
  return field.value?.trim() ?? "";
}

function escapeHl7(input: string) {
  return input
    .replaceAll("\\", "\\E\\")
    .replaceAll("|", "\\F\\")
    .replaceAll("^", "\\S\\")
    .replaceAll("~", "\\R\\")
    .replaceAll("&", "\\T\\")
    .replaceAll("\r", "\\X0D\\")
    .replaceAll("\n", "\\.br\\");
}

function compactDate(input: string) {
  return input.replace(/[^0-9]/g, "").slice(0, 14);
}

function eventFor(type: DocumentType) {
  switch (type) {
    case "registration":
      return { message: "ADT^A04^ADT_A01", event: "A04" };
    case "transfer":
      return { message: "ADT^A02^ADT_A02", event: "A02" };
    case "referral":
      return { message: "REF^I12^REF_I12", event: "I12" };
    default:
      return { message: "ADT^A28^ADT_A05", event: "A28" };
  }
}

function segment(name: string, fields: string[]) {
  return [name, ...fields.map(escapeHl7)].join("|");
}

export function buildHl7(extraction: ReviewedExtraction) {
  const event = eventFor(extraction.document_type);
  const now = compactDate(new Date().toISOString());
  const controlId = randomUUID().replaceAll("-", "").slice(0, 20);
  const identifiers = [
    v(extraction.patient.health_card_number)
      ? `${v(extraction.patient.health_card_number)}^^^HEALTHCARD^HC`
      : "",
    v(extraction.patient.mrn) ? `${v(extraction.patient.mrn)}^^^PAPERCUT^MR` : "",
  ]
    .filter(Boolean)
    .join("~");
  const fromOrganization = escapeHl7(v(extraction.transfer.from_organization) || "LOCAL");
  const toOrganization = escapeHl7(v(extraction.transfer.to_organization) || "LOCAL");
  const segments = [
    `MSH|^~\\&|PAPERCUT|${fromOrganization}|RECEIVER|${toOrganization}|${now}||${event.message}|${controlId}|P|2.5.1`,
    segment("EVN", [event.event, now]),
    segment("PID", [
      "1",
      "",
      identifiers,
      "",
      `${v(extraction.patient.family_name)}^${v(extraction.patient.given_name)}`,
      "",
      compactDate(v(extraction.patient.date_of_birth)),
      v(extraction.patient.sex),
      "",
      "",
      v(extraction.patient.address),
      "",
      [v(extraction.patient.phone), v(extraction.patient.email)].filter(Boolean).join("~"),
      "",
      v(extraction.patient.preferred_language),
    ]),
    segment("PV1", [
      "1",
      "O",
      v(extraction.transfer.to_organization),
      "",
      "",
      "",
      "",
      "",
      "",
      v(extraction.transfer.reason),
    ]),
  ];

  extraction.allergies.forEach((allergy, index) => {
    if (!v(allergy.substance)) return;
    segments.push(
      segment("AL1", [
        String(index + 1),
        "DA",
        v(allergy.substance),
        v(allergy.severity),
        v(allergy.reaction),
      ]),
    );
  });
  extraction.conditions.forEach((condition, index) => {
    if (!v(condition.name)) return;
    segments.push(
      segment("DG1", [
        String(index + 1),
        "",
        v(condition.name),
        "",
        compactDate(v(condition.onset_date)),
        "",
        v(condition.clinical_status),
      ]),
    );
  });
  let obx = 1;
  extraction.medications.forEach((medication) => {
    if (!v(medication.name)) return;
    const summary = [
      v(medication.name),
      v(medication.dose),
      v(medication.route),
      v(medication.frequency),
      v(medication.status),
      v(medication.start_date),
      v(medication.end_date),
    ]
      .filter(Boolean)
      .join("; ");
    segments.push(segment("OBX", [String(obx++), "TX", "MEDHX^Medication history", "", summary, "", "", "", "", "", "F"]));
  });
  extraction.additional_fields.forEach((field) => {
    if (!field.value) return;
    segments.push(
      segment("OBX", [
        String(obx++),
        "TX",
        `${field.section}.${field.label}^${field.label}`,
        "",
        field.value,
        "",
        "",
        "",
        "",
        "",
        "F",
      ]),
    );
  });
  return `${segments.join("\r")}\r`;
}

export function parseHl7Segments(message: string) {
  // Validate the message through the required HL7 library before exposing a
  // lightweight segment view used by tests and downstream assertions.
  new Parser().parse(message);
  return message
    .trim()
    .split(/\r?\n|\r/)
    .filter(Boolean)
    .map((line) => {
      const [name, ...fields] = line.split("|");
      return { name, fields };
    });
}
