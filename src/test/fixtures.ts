import { normalizeModelExtraction, type ReviewedExtraction } from "@/lib/extraction-schema";

const f = (value: string | null, confidence = 0.96) => ({ value, confidence });

export function syntheticExtraction(): ReviewedExtraction {
  return normalizeModelExtraction({
    detected_languages: ["English", "French"],
    document_type: "transfer",
    raw_transcription: "SYNTHETIC TEST RECORD\nPatient: Amélie Tremblay\nAllergie: pénicilline",
    patient: {
      given_name: f("Amélie"), family_name: f("Tremblay"), date_of_birth: f("1988-04-12"),
      sex: f("female"), health_card_number: f("SYNTH-1001"), mrn: f("MRN-DEMO-21"),
      phone: f("555-0101"), email: f("amelie@example.test"), address: f("10 rue Exemple, Ottawa"),
      preferred_language: f("français"),
    },
    transfer: {
      from_organization: f("Clinique Exemple"), to_organization: f("Hôpital Démo"), reason: f("Continuité des soins"),
    },
    medications: [{
      name: f("Metformin"), dose: f("500 mg"), route: f("oral"), frequency: f("twice daily"),
      status: f("active"), start_date: f("2024-01-01"), end_date: f(null, 0.2),
    }],
    allergies: [{ substance: f("pénicilline"), reaction: f("urticaire"), severity: f("high"), clinical_status: f("active") }],
    conditions: [{ name: f("Diabète type 2"), clinical_status: f("active"), onset_date: f("2022-06-01"), notes: f("Suivi régulier") }],
    additional_fields: [{ section: "Insurance", label: "Plan", value: "DEMO-PLAN", language: "English", confidence: 0.68 }],
    overall_confidence: 0.9,
  });
}
