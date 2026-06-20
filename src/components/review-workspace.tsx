"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm, useWatch, type FieldPath, type UseFormRegister } from "react-hook-form";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Edit3,
  FileJson2,
  FileText,
  LoaderCircle,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  emptyReviewedField,
  prepareReviewedExtraction,
  type ReviewedExtraction,
  type ReviewedField,
} from "@/lib/extraction-schema";

type DocumentPayload = {
  document: {
    id: string;
    filename: string;
    page_count: number;
    status: string;
    error_message: string | null;
    approved_at: string | null;
    page_urls: string[];
  };
  extraction: { id: string; model: string; data: ReviewedExtraction } | null;
};

const identityFields = [
  ["given_name", "Given name"],
  ["family_name", "Family name"],
  ["date_of_birth", "Date of birth"],
  ["sex", "Sex / gender"],
  ["health_card_number", "Health card number"],
  ["mrn", "Medical record number"],
  ["phone", "Phone"],
  ["email", "Email"],
  ["address", "Address"],
  ["preferred_language", "Preferred language"],
] as const;

const transferFields = [
  ["from_organization", "From organization"],
  ["to_organization", "To organization"],
  ["reason", "Reason for transfer / referral"],
] as const;

function FieldInput({
  label,
  name,
  field,
  register,
  disabled,
  multiline = false,
}: {
  label: string;
  name: FieldPath<ReviewedExtraction>;
  field?: ReviewedField;
  register: UseFormRegister<ReviewedExtraction>;
  disabled: boolean;
  multiline?: boolean;
}) {
  const low = (field?.confidence ?? 1) < 0.75;
  const inputClass = `field-input ${low ? "low-confidence" : ""}`;
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
        <span>{label}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
            low ? "bg-amber-100 text-amber-800" : field?.verified ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-500"
          }`}
        >
          {field?.verified ? "Verified" : `${Math.round((field?.confidence ?? 1) * 100)}%`}
        </span>
      </span>
      {multiline ? (
        <textarea
          rows={3}
          disabled={disabled}
          className={`${inputClass} resize-y`}
          {...register(name, { setValueAs: (value) => value === "" ? null : value })}
        />
      ) : (
        <input
          disabled={disabled}
          className={inputClass}
          {...register(name, { setValueAs: (value) => value === "" ? null : value })}
        />
      )}
    </label>
  );
}

function Section({
  title,
  subtitle,
  children,
  defaultOpen = true,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-slate-200 py-5 last:border-b-0">
      <button type="button" onClick={() => setOpen((value) => !value)} className="focus-ring flex w-full items-start justify-between rounded-md text-left">
        <span>
          <span className="block text-sm font-bold text-slate-900">{title}</span>
          <span className="mt-0.5 block text-xs leading-5 text-slate-500">{subtitle}</span>
        </span>
        <ChevronDown size={18} className={`mt-1 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="mt-4">{children}</div>}
    </section>
  );
}

function blankMedication() {
  return {
    name: emptyReviewedField(), dose: emptyReviewedField(), route: emptyReviewedField(),
    frequency: emptyReviewedField(), status: emptyReviewedField(), start_date: emptyReviewedField(), end_date: emptyReviewedField(),
  };
}
function blankAllergy() {
  return { substance: emptyReviewedField(), reaction: emptyReviewedField(), severity: emptyReviewedField(), clinical_status: emptyReviewedField() };
}
function blankCondition() {
  return { name: emptyReviewedField(), clinical_status: emptyReviewedField(), onset_date: emptyReviewedField(), notes: emptyReviewedField() };
}

function SourceViewer({ payload }: { payload: DocumentPayload }) {
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(0.85);
  const urls = payload.document.page_urls;
  return (
    <div className="flex h-full min-h-[640px] overflow-hidden bg-slate-800">
      <aside className="w-24 shrink-0 overflow-y-auto border-r border-slate-700 bg-slate-900/70 p-3">
        <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">Pages</p>
        <div className="space-y-3">
          {urls.map((url, index) => (
            <button
              type="button"
              key={url}
              onClick={() => setPage(index)}
              className={`focus-ring block w-full overflow-hidden rounded border-2 bg-white ${page === index ? "border-sky-400" : "border-transparent opacity-75 hover:opacity-100"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Page ${index + 1} thumbnail`} className="aspect-[3/4] w-full object-cover object-top" />
              <span className="block bg-slate-950 py-1 text-[10px] font-bold text-white">{index + 1}</span>
            </button>
          ))}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 items-center justify-between border-b border-slate-700 bg-slate-900/80 px-4 text-white">
          <span className="min-w-0 truncate text-xs font-semibold">{payload.document.filename}</span>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Zoom out" className="focus-ring rounded p-2 hover:bg-white/10" onClick={() => setZoom((z) => Math.max(0.45, z - 0.1))}><ZoomOut size={16} /></button>
            <span className="w-12 text-center text-[11px] font-bold">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" className="focus-ring rounded p-2 hover:bg-white/10" onClick={() => setZoom((z) => Math.min(1.6, z + 0.1))}><ZoomIn size={16} /></button>
            <button type="button" aria-label="Fit page" className="focus-ring ml-1 rounded p-2 hover:bg-white/10" onClick={() => setZoom(0.85)}><Maximize2 size={16} /></button>
          </div>
        </div>
        <div className="flex flex-1 items-start justify-center overflow-auto p-6 lg:p-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={urls[page]}
            alt={`Source document page ${page + 1}`}
            className="block origin-top shadow-2xl"
            style={{ width: `${zoom * 780}px`, maxWidth: "none" }}
          />
        </div>
      </div>
    </div>
  );
}

function ExtractionForm({ payload, reload }: { payload: DocumentPayload; reload: () => Promise<void> }) {
  const router = useRouter();
  const data = payload.extraction!.data;
  const [editing, setEditing] = useState(payload.document.status !== "approved");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const { register, control, getValues, reset, formState } = useForm<ReviewedExtraction>({ defaultValues: data });
  const medications = useFieldArray({ control, name: "medications" });
  const allergies = useFieldArray({ control, name: "allergies" });
  const conditions = useFieldArray({ control, name: "conditions" });
  const additional = useFieldArray({ control, name: "additional_fields" });
  const current = useWatch({ control }) as ReviewedExtraction;
  const disabled = !editing || Boolean(busy);

  const lowConfidenceCount = useMemo(() => {
    let count = 0;
    const visit = (item: unknown) => {
      if (!item || typeof item !== "object") return;
      if ("confidence" in item && typeof (item as { confidence: unknown }).confidence === "number") {
        if ((item as { confidence: number }).confidence < 0.75) count += 1;
        return;
      }
      Object.values(item).forEach(visit);
    };
    visit(current);
    return count;
  }, [current]);

  const save = async () => {
    setBusy("save"); setError(""); setNotice("");
    try {
      const reviewed = prepareReviewedExtraction(getValues());
      const response = await fetch(`/api/documents/${payload.document.id}/extraction`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: reviewed }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Save failed.");
      reset(result.extraction);
      setNotice("Reviewed changes saved. Approval is required before export.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Save failed.");
      return false;
    } finally { setBusy(""); }
  };

  const approve = async () => {
    const saved = await save();
    if (!saved) return;
    setBusy("approve"); setError("");
    try {
      const response = await fetch(`/api/documents/${payload.document.id}/approve`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Approval failed.");
      setEditing(false);
      setNotice("Approved. All export formats are now available.");
      await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Approval failed."); }
    finally { setBusy(""); }
  };

  const download = async (format: string) => {
    setBusy(format); setError("");
    try {
      const response = await fetch(`/api/documents/${payload.document.id}/export?format=${format}`, { method: "POST" });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error?.message ?? "Export failed.");
      }
      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") ?? "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? `${payload.document.id}.${format}`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Export failed."); }
    finally { setBusy(""); }
  };

  const retry = async () => {
    setBusy("retry"); setError("");
    try {
      const response = await fetch(`/api/documents/${payload.document.id}/extract?force=true`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Extraction failed.");
      router.refresh(); await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Extraction failed."); }
    finally { setBusy(""); }
  };

  const exportButtons = [
    ["fhir", "FHIR JSON", FileJson2], ["hl7", "HL7 v2", FileText], ["csv", "CSV", FileText],
    ["pdf", "PDF", FileText], ["docx", "DOCX", FileText],
  ] as const;

  return (
    <div className="flex h-full min-h-[640px] flex-col bg-white">
      <div className="border-b border-slate-200 px-5 py-4 lg:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-950">Review extracted data</h1>
              {current.detected_languages.map((language) => <span key={language} className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-800">{language}</span>)}
            </div>
            <p className="mt-1 text-xs text-slate-500">Model: {payload.extraction?.model} · Overall confidence {Math.round(current.overall_confidence * 100)}%</p>
          </div>
          <button type="button" disabled={Boolean(busy)} onClick={retry} className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100">
            <RefreshCw size={14} /> Re-run
          </button>
        </div>
        <div className={`mt-4 flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs ${lowConfidenceCount ? "bg-amber-50 text-amber-900" : "bg-teal-50 text-teal-900"}`}>
          {lowConfidenceCount ? <AlertCircle size={16} className="shrink-0" /> : <CheckCircle2 size={16} className="shrink-0" />}
          <span className="font-semibold">{lowConfidenceCount ? `${lowConfidenceCount} low-confidence values need attention.` : "No low-confidence values detected."}</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 lg:px-6">
        <section className="border-b border-slate-200 py-5">
          <label className="block text-xs font-bold text-slate-700">Document type</label>
          <select disabled={disabled} className="field-input mt-1.5" {...register("document_type")}>
            <option value="registration">Registration</option><option value="transfer">Transfer</option>
            <option value="referral">Referral</option><option value="other">Other / update</option>
          </select>
        </section>

        <Section title="Patient identity" subtitle="Canonical identity and contact fields">
          <div className="grid gap-4 sm:grid-cols-2">
            {identityFields.map(([key, label]) => <FieldInput key={key} label={label} name={`patient.${key}.value`} field={current.patient[key]} register={register} disabled={disabled} multiline={key === "address"} />)}
          </div>
        </Section>
        <Section title="Transfer & referral" subtitle="Organizations and reason for care transition">
          <div className="grid gap-4 sm:grid-cols-2">
            {transferFields.map(([key, label]) => <FieldInput key={key} label={label} name={`transfer.${key}.value`} field={current.transfer[key]} register={register} disabled={disabled} multiline={key === "reason"} />)}
          </div>
        </Section>
        <Section title={`Medications (${medications.fields.length})`} subtitle="Current and past medication statements" defaultOpen={medications.fields.length > 0}>
          <div className="space-y-5">
            {medications.fields.map((item, index) => (
              <div key={item.id} className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0">
                <div className="mb-3 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Medication {index + 1}</span><button type="button" disabled={disabled} onClick={() => medications.remove(index)} className="focus-ring rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"><Minus size={15} /></button></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(["name", "dose", "route", "frequency", "status", "start_date", "end_date"] as const).map((key) => <FieldInput key={key} label={key.replaceAll("_", " ")} name={`medications.${index}.${key}.value`} field={current.medications[index]?.[key]} register={register} disabled={disabled} />)}
                </div>
              </div>
            ))}
            <button type="button" disabled={disabled} onClick={() => medications.append(blankMedication())} className="focus-ring inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Plus size={14} /> Add medication</button>
          </div>
        </Section>
        <Section title={`Allergies (${allergies.fields.length})`} subtitle="Substances, reactions, severity, and status" defaultOpen={allergies.fields.length > 0}>
          <div className="space-y-5">
            {allergies.fields.map((item, index) => <div key={item.id} className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0"><div className="mb-3 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Allergy {index + 1}</span><button type="button" disabled={disabled} onClick={() => allergies.remove(index)} className="focus-ring rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"><Minus size={15} /></button></div><div className="grid gap-4 sm:grid-cols-2">{(["substance", "reaction", "severity", "clinical_status"] as const).map((key) => <FieldInput key={key} label={key.replaceAll("_", " ")} name={`allergies.${index}.${key}.value`} field={current.allergies[index]?.[key]} register={register} disabled={disabled} />)}</div></div>)}
            <button type="button" disabled={disabled} onClick={() => allergies.append(blankAllergy())} className="focus-ring inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Plus size={14} /> Add allergy</button>
          </div>
        </Section>
        <Section title={`Conditions (${conditions.fields.length})`} subtitle="Clinical conditions and relevant history" defaultOpen={conditions.fields.length > 0}>
          <div className="space-y-5">
            {conditions.fields.map((item, index) => <div key={item.id} className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0"><div className="mb-3 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Condition {index + 1}</span><button type="button" disabled={disabled} onClick={() => conditions.remove(index)} className="focus-ring rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"><Minus size={15} /></button></div><div className="grid gap-4 sm:grid-cols-2">{(["name", "clinical_status", "onset_date", "notes"] as const).map((key) => <FieldInput key={key} label={key.replaceAll("_", " ")} name={`conditions.${index}.${key}.value`} field={current.conditions[index]?.[key]} register={register} disabled={disabled} multiline={key === "notes"} />)}</div></div>)}
            <button type="button" disabled={disabled} onClick={() => conditions.append(blankCondition())} className="focus-ring inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Plus size={14} /> Add condition</button>
          </div>
        </Section>
        <Section title={`Additional fields (${additional.fields.length})`} subtitle="Every unexpected labeled value is preserved">
          <div className="space-y-4">
            {additional.fields.map((item, index) => (
              <div key={item.id} className="grid gap-3 border-t border-slate-200 pt-4 first:border-t-0 first:pt-0 sm:grid-cols-[1fr_1fr_auto]">
                <input disabled={disabled} aria-label={`Additional field ${index + 1} section`} className="field-input" placeholder="Section" {...register(`additional_fields.${index}.section`)} />
                <input disabled={disabled} aria-label={`Additional field ${index + 1} label`} className="field-input" placeholder="Label" {...register(`additional_fields.${index}.label`)} />
                <button type="button" disabled={disabled} onClick={() => additional.remove(index)} className="focus-ring rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-700"><Minus size={16} /></button>
                <div className="sm:col-span-2"><FieldInput label="Value" name={`additional_fields.${index}.value`} field={current.additional_fields[index]} register={register} disabled={disabled} multiline /></div>
                <input disabled={disabled} aria-label={`Additional field ${index + 1} language`} className="field-input" placeholder="Language" {...register(`additional_fields.${index}.language`)} />
              </div>
            ))}
            <button type="button" disabled={disabled} onClick={() => additional.append({ section: "Other", label: "", value: null, originalValue: null, language: "", confidence: 1, verified: true })} className="focus-ring inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Plus size={14} /> Add field</button>
          </div>
        </Section>
        <Section title="Full transcription" subtitle="Faithful source transcription for reference" defaultOpen={false}>
          <textarea disabled={disabled} rows={12} className="field-input resize-y font-mono text-xs leading-5" {...register("raw_transcription")} />
        </Section>
      </div>

      <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 lg:px-6">
        {error && <div role="alert" className="mb-3 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-800"><AlertCircle size={15} />{error}</div>}
        {notice && <div role="status" className="mb-3 flex items-center gap-2 rounded-lg bg-teal-50 p-3 text-xs font-semibold text-teal-800"><Check size={15} />{notice}</div>}
        {payload.document.status === "approved" && !editing ? (
          <div>
            <div className="mb-3 flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-bold text-teal-800"><ShieldCheck size={18} /> Approved for export</span><button type="button" onClick={() => setEditing(true)} className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-200"><Edit3 size={14} /> Edit data</button></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{exportButtons.map(([format, label, Icon]) => <button key={format} type="button" disabled={Boolean(busy)} onClick={() => download(format)} className="focus-ring inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-2.5 text-xs font-bold text-slate-700 hover:border-sky-400 hover:text-sky-800 disabled:opacity-50">{busy === format ? <LoaderCircle className="animate-spin" size={14} /> : <Icon size={14} />}{label}<Download size={12} /></button>)}</div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={Boolean(busy) || !formState.isDirty} onClick={save} className="focus-ring inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40">{busy === "save" ? <LoaderCircle className="animate-spin" size={16} /> : <Save size={16} />} Save review</button>
            <button type="button" disabled={Boolean(busy)} onClick={approve} className="focus-ring inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">{busy === "approve" || busy === "save" ? <LoaderCircle className="animate-spin" size={16} /> : <ShieldCheck size={16} />} Approve data</button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReviewWorkspace({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [payload, setPayload] = useState<DocumentPayload | null>(null);
  const [error, setError] = useState("");
  const [mobileTab, setMobileTab] = useState<"source" | "data">("data");

  const load = useCallback(async () => {
    const response = await fetch(`/api/documents/${documentId}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to load the document.");
    if (!result.extraction) {
      router.replace(`/documents/${documentId}/processing`);
      return;
    }
    setPayload(result);
  }, [documentId, router]);

  useEffect(() => {
    // Initial remote data hydration is intentionally owned by this client workspace.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load().catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load the document."));
  }, [load]);

  if (error) return <div className="mx-auto max-w-xl p-10 text-center"><AlertCircle className="mx-auto text-red-600" size={30} /><h1 className="mt-4 text-xl font-bold">Unable to open review</h1><p className="mt-2 text-sm text-slate-600">{error}</p></div>;
  if (!payload) return <div className="grid min-h-[70vh] place-items-center"><LoaderCircle className="animate-spin text-sky-800" size={32} /></div>;

  return (
    <div>
      <div className="flex border-b border-slate-200 bg-white lg:hidden">
        {(["source", "data"] as const).map((tab) => <button key={tab} type="button" onClick={() => setMobileTab(tab)} className={`flex-1 border-b-2 px-4 py-3 text-sm font-bold capitalize ${mobileTab === tab ? "border-sky-700 text-sky-800" : "border-transparent text-slate-500"}`}>{tab === "data" ? "Review data" : "Source document"}</button>)}
      </div>
      <main className="mx-auto grid max-w-[1800px] lg:h-[calc(100vh-65px)] lg:grid-cols-[minmax(0,55fr)_minmax(480px,45fr)]">
        <div className={`${mobileTab === "source" ? "block" : "hidden"} lg:block lg:min-w-0`}><SourceViewer payload={payload} /></div>
        <div className={`${mobileTab === "data" ? "block" : "hidden"} border-l border-slate-200 lg:block lg:min-w-0`}><ExtractionForm payload={payload} reload={load} /></div>
      </main>
    </div>
  );
}
