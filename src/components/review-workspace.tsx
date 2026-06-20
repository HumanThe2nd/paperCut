"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Download,
  Eye, EyeOff, FileJson2, FileText, GripVertical, LoaderCircle, Maximize2, Plus,
  RefreshCw, Save, ShieldCheck, ZoomIn, ZoomOut,
} from "lucide-react";
import {
  confidenceBand, prepareReviewedExtraction,
  type ReviewedExtraction, type ReviewedField,
} from "@/lib/extraction-schema";

type DocumentPayload = {
  document: { id: string; filename: string; page_count: number; status: string; error_message: string | null; approved_at: string | null; page_urls: string[] };
  extraction: { id: string; model: string; data: ReviewedExtraction } | null;
};

type FieldRef = {
  id: string; section: string; label: string; path: Array<string | number>; field: ReviewedField;
  language?: string; additionalIndex?: number;
};

const identityFields = [
  ["given_name", "Given name"], ["family_name", "Family name"], ["date_of_birth", "Date of birth"],
  ["sex", "Sex / gender"], ["health_card_number", "Health card number"], ["mrn", "Medical record number"],
  ["phone", "Phone"], ["email", "Email"], ["address", "Address"], ["preferred_language", "Preferred language"],
] as const;
const transferFields = [["from_organization", "From organization"], ["to_organization", "To organization"], ["reason", "Reason for transfer / referral"]] as const;
const medicationFields = [["name", "Medication name"], ["dose", "Dose"], ["route", "Route"], ["frequency", "Frequency"], ["status", "Status"], ["start_date", "Start date"], ["end_date", "End date"]] as const;
const allergyFields = [["substance", "Substance"], ["reaction", "Reaction"], ["severity", "Severity"], ["clinical_status", "Clinical status"]] as const;
const conditionFields = [["name", "Condition"], ["clinical_status", "Clinical status"], ["onset_date", "Onset date"], ["notes", "Notes"]] as const;
const sectionOrder = ["Patient identity", "Transfer & referral", "Medications", "Allergies", "Conditions", "Other / unmapped"];

function fieldsFor(data: ReviewedExtraction): FieldRef[] {
  const result: FieldRef[] = [];
  identityFields.forEach(([key, label]) => result.push({ id: data.patient[key].id || `patient.${key}`, section: sectionOrder[0], label, path: ["patient", key], field: data.patient[key] }));
  transferFields.forEach(([key, label]) => result.push({ id: data.transfer[key].id || `transfer.${key}`, section: sectionOrder[1], label, path: ["transfer", key], field: data.transfer[key] }));
  data.medications.forEach((record, index) => medicationFields.forEach(([key, label]) => result.push({ id: record[key].id || `medications.${index}.${key}`, section: sectionOrder[2], label: `${label}${key === "name" ? ` ${index + 1}` : ""}`, path: ["medications", index, key], field: record[key] })));
  data.allergies.forEach((record, index) => allergyFields.forEach(([key, label]) => result.push({ id: record[key].id || `allergies.${index}.${key}`, section: sectionOrder[3], label: `${label}${key === "substance" ? ` ${index + 1}` : ""}`, path: ["allergies", index, key], field: record[key] })));
  data.conditions.forEach((record, index) => conditionFields.forEach(([key, label]) => result.push({ id: record[key].id || `conditions.${index}.${key}`, section: sectionOrder[4], label: `${label}${key === "name" ? ` ${index + 1}` : ""}`, path: ["conditions", index, key], field: record[key] })));
  data.additional_fields.forEach((field, index) => result.push({ id: field.id || `additional.${index}`, section: field.section || sectionOrder[5], label: field.label || `Additional field ${index + 1}`, path: ["additional_fields", index], field, language: field.language, additionalIndex: index }));
  return result;
}

function updateAtPath(data: ReviewedExtraction, path: Array<string | number>, update: (value: ReviewedField) => ReviewedField) {
  const clone = structuredClone(data) as unknown as Record<string | number, unknown>;
  let current = clone;
  for (const key of path.slice(0, -1)) current = current[key] as Record<string | number, unknown>;
  const last = path[path.length - 1];
  current[last] = update(current[last] as ReviewedField);
  return clone as unknown as ReviewedExtraction;
}

function confidenceClasses(confidence: number) {
  const band = confidenceBand(confidence);
  if (band === "high") return "bg-emerald-100 text-emerald-800 border-emerald-300";
  if (band === "medium") return "bg-amber-100 text-amber-800 border-amber-300";
  return "bg-red-100 text-red-800 border-red-300";
}

function ConfidenceBadge({ value }: { value: number }) {
  return <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums ${confidenceClasses(value)}`}>{Math.round(value * 100)}%</span>;
}

function ConfidenceQueue({ fields, selectedId, showEmpty, onSelect, onToggleEmpty, onMove, onAdd }: {
  fields: FieldRef[]; selectedId: string; showEmpty: boolean; onSelect: (field: FieldRef) => void;
  onToggleEmpty: () => void; onMove: (fieldId: string, section: string) => void; onAdd: (section: string) => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(sectionOrder.map((section) => [section, true])));
  const visible = fields.filter((item) => showEmpty || Boolean(item.field.value));
  const needsReview = visible.filter((item) => !item.field.verified && item.field.confidence < 0.9).length;
  return (
    <aside className="flex h-full min-h-0 flex-col border-r border-slate-200 bg-white">
      <div className="border-b border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold text-slate-950">Confidence queue</h2><span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{needsReview}</span></div>
        <p className="mt-1 text-[11px] leading-4 text-slate-500">Select a value to locate and verify its source.</p>
        <button type="button" onClick={onToggleEmpty} className="focus-ring mt-3 inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100">
          {showEmpty ? <EyeOff size={14} /> : <Eye size={14} />}{showEmpty ? "Hide empty fields" : "Show empty fields"}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sectionOrder.map((section) => {
          const sectionFields = visible.filter((item) => item.section === section).sort((a, b) => a.field.confidence - b.field.confidence);
          return (
            <section key={section} onDragOver={(event) => event.preventDefault()} onDrop={(event) => onMove(event.dataTransfer.getData("text/field-id"), section)} className="border-b border-slate-200">
              <div className="flex items-center gap-1 px-3 py-2.5">
                <button type="button" onClick={() => setOpen((value) => ({ ...value, [section]: !value[section] }))} className="focus-ring flex min-w-0 flex-1 items-center justify-between text-left">
                  <span className="truncate text-xs font-bold text-slate-800">{section}</span><span className="ml-2 flex items-center gap-1.5"><span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{sectionFields.length}</span><ChevronDown size={14} className={`text-slate-400 transition ${open[section] ? "rotate-180" : ""}`} /></span>
                </button>
                <button type="button" aria-label={`Add field to ${section}`} onClick={() => onAdd(section)} className="focus-ring rounded p-1 text-slate-400 hover:bg-sky-50 hover:text-sky-800"><Plus size={13} /></button>
              </div>
              {open[section] && <div className="pb-1">
                {sectionFields.map((item) => (
                  <button key={item.id} draggable onDragStart={(event) => event.dataTransfer.setData("text/field-id", item.id)} type="button" onClick={() => onSelect(item)} className={`focus-ring flex w-full items-center gap-2 border-l-3 px-3 py-2 text-left transition ${selectedId === item.id ? "border-sky-700 bg-sky-50" : "border-transparent hover:bg-slate-50"}`}>
                    <GripVertical size={12} className="shrink-0 text-slate-300" /><ConfidenceBadge value={item.field.confidence} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-semibold text-slate-700">{item.label}</span><span className={`block truncate text-[10px] ${item.field.value ? "text-slate-500" : "italic text-slate-400"}`}>{item.field.value || "Empty"}</span></span>
                  </button>
                ))}
                {!sectionFields.length && <p className="px-4 pb-2 text-[10px] italic text-slate-400">No visible values</p>}
              </div>}
            </section>
          );
        })}
      </div>
    </aside>
  );
}

function SourceViewer({ payload, fields, selected, page, onPage, onSelect }: {
  payload: DocumentPayload; fields: FieldRef[]; selected?: FieldRef; page: number;
  onPage: (page: number) => void; onSelect: (field: FieldRef) => void;
}) {
  const [zoom, setZoom] = useState(0.82);
  const urls = payload.document.page_urls;
  const pageFields = fields.filter((item) => item.field.sourceAnchors.some((anchor) => anchor.page === page + 1));
  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-slate-100">
      <aside className="w-[86px] shrink-0 overflow-y-auto border-r border-slate-200 bg-white p-2">
        {urls.map((url, index) => <button type="button" key={url} onClick={() => onPage(index)} className={`focus-ring mb-2 block w-full overflow-hidden rounded border-2 bg-white ${page === index ? "border-sky-700 shadow" : "border-slate-200 opacity-75 hover:opacity-100"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Page ${index + 1} thumbnail`} className="aspect-[3/4] w-full object-cover object-top" /><span className="block py-1 text-[10px] font-bold text-slate-600">{index + 1}</span>
        </button>)}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3">
          <div className="flex items-center gap-1"><button type="button" disabled={page === 0} onClick={() => onPage(page - 1)} className="focus-ring rounded p-2 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft size={16} /></button><span className="w-16 text-center text-[11px] font-bold text-slate-600">{page + 1} / {urls.length}</span><button type="button" disabled={page + 1 === urls.length} onClick={() => onPage(page + 1)} className="focus-ring rounded p-2 hover:bg-slate-100 disabled:opacity-30"><ChevronRight size={16} /></button></div>
          <div className="flex items-center gap-1"><button type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(0.45, value - 0.1))} className="focus-ring rounded p-2 hover:bg-slate-100"><ZoomOut size={16} /></button><span className="w-11 text-center text-[10px] font-bold">{Math.round(zoom * 100)}%</span><button type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(1.6, value + 0.1))} className="focus-ring rounded p-2 hover:bg-slate-100"><ZoomIn size={16} /></button><button type="button" aria-label="Fit width" onClick={() => setZoom(0.82)} className="focus-ring rounded p-2 hover:bg-slate-100"><Maximize2 size={16} /></button></div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-5">
          {urls[page] ? <div className="relative mx-auto shadow-xl" style={{ width: `${zoom * 780}px` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urls[page]} alt={`Source page ${page + 1}`} className="block h-auto w-full bg-white" />
            {pageFields.flatMap((item) => item.field.sourceAnchors.filter((anchor) => anchor.page === page + 1).map((anchor, index) => <button type="button" key={`${item.id}-${index}`} title={`${item.label}: ${anchor.text}`} aria-label={`Select ${item.label}`} onClick={() => onSelect(item)} className={`absolute border-2 transition ${selected?.id === item.id ? "z-20 border-amber-500 bg-amber-300/20 shadow-[0_0_0_2px_rgba(245,158,11,.18)]" : "z-10 border-sky-500/70 bg-sky-300/10 hover:bg-sky-300/25"}`} style={{ left: `${anchor.bbox.x * 100}%`, top: `${anchor.bbox.y * 100}%`, width: `${anchor.bbox.width * 100}%`, height: `${anchor.bbox.height * 100}%` }} />))}
          </div> : <div className="grid h-full place-items-center text-sm text-slate-500">No source page is attached to this imported record.</div>}
        </div>
      </div>
    </div>
  );
}

function FieldDetails({ field, disabled, onChange, onMove, onVerify }: {
  field?: FieldRef; disabled: boolean; onChange: (value: string | null) => void;
  onMove: (section: string) => void; onVerify: (verified: boolean) => void;
}) {
  if (!field) return <div className="grid h-full place-items-center p-8 text-center"><div><FileText className="mx-auto text-slate-300" size={34} /><p className="mt-3 text-sm font-bold text-slate-700">Select a field</p><p className="mt-1 text-xs text-slate-500">Choose a queue item or source highlight to review it.</p></div></div>;
  const anchor = field.field.sourceAnchors[0];
  const multiline = field.label.toLowerCase().includes("address") || field.label.toLowerCase().includes("notes") || (field.field.value?.length ?? 0) > 80;
  return <div className="flex h-full min-h-0 flex-col bg-white">
    <div className="border-b border-slate-200 px-5 py-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Field</p><div className="mt-1 flex items-center justify-between gap-3"><h2 className="text-sm font-bold text-slate-900">{field.label}</h2><ConfidenceBadge value={field.field.confidence} /></div></div>
    <div className="min-h-0 flex-1 overflow-y-auto p-5">
      <section><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Source from document</p><div className={`mt-2 rounded-lg border p-3 text-sm leading-6 ${anchor ? "border-amber-300 bg-amber-50 text-slate-800" : "border-slate-200 bg-slate-50 italic text-slate-400"}`}>{anchor?.text || "No source location—this field was added or imported."}</div>{anchor && <p className="mt-1.5 text-[10px] text-slate-500">Page {anchor.page} · normalized bounding box</p>}</section>
      <section className="mt-6"><label className="text-xs font-bold text-slate-700">Extracted value</label>{multiline ? <textarea disabled={disabled} rows={5} value={field.field.value ?? ""} onChange={(event) => onChange(event.target.value || null)} className={`field-input mt-2 resize-y confidence-${confidenceBand(field.field.confidence)}`} /> : <input disabled={disabled} value={field.field.value ?? ""} onChange={(event) => onChange(event.target.value || null)} className={`field-input mt-2 confidence-${confidenceBand(field.field.confidence)}`} />}</section>
      <section className="mt-5"><label className="text-xs font-bold text-slate-700">Section</label><select disabled={disabled} value={sectionOrder.includes(field.section) ? field.section : "Other / unmapped"} onChange={(event) => onMove(event.target.value)} className="field-input mt-2">{sectionOrder.map((section) => <option key={section}>{section}</option>)}</select><p className="mt-1.5 text-[10px] leading-4 text-slate-500">Drag queue items between section headers or choose a destination here.</p></section>
      <section className="mt-5 flex items-center justify-between rounded-lg border border-slate-200 p-3"><div><p className="text-xs font-bold text-slate-700">Human verified</p><p className="mt-0.5 text-[10px] text-slate-500">Required for uncertain handwriting.</p></div><input type="checkbox" disabled={disabled} checked={field.field.verified} onChange={(event) => onVerify(event.target.checked)} className="size-4 accent-teal-700" /></section>
      <section className="mt-6 border-t border-slate-200 pt-5"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Mappings & provenance</p><dl className="mt-3 grid grid-cols-2 gap-3 text-[11px]"><div><dt className="text-slate-400">FHIR</dt><dd className="mt-0.5 font-bold text-slate-700">{field.section}</dd></div><div><dt className="text-slate-400">HL7</dt><dd className="mt-0.5 font-bold text-slate-700">{field.section === "Allergies" ? "AL1" : field.section === "Conditions" ? "DG1" : "OBX"}</dd></div><div><dt className="text-slate-400">Modified by</dt><dd className="mt-0.5 font-bold capitalize text-slate-700">{field.field.modifiedBy}</dd></div><div><dt className="text-slate-400">Field ID</dt><dd className="mt-0.5 truncate font-mono text-[9px] text-slate-500">{field.id}</dd></div></dl></section>
    </div>
  </div>;
}

export function ReviewWorkspace({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [payload, setPayload] = useState<DocumentPayload | null>(null);
  const [data, setData] = useState<ReviewedExtraction | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [page, setPage] = useState(0);
  const [showEmpty, setShowEmpty] = useState(false);
  const [editing, setEditing] = useState(true);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [mobileTab, setMobileTab] = useState<"queue" | "source" | "details">("details");
  const hydrated = useRef(false);
  const latestData = useRef<ReviewedExtraction | null>(null);
  const lastSaved = useRef("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/documents/${documentId}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to load the document.");
    if (!result.extraction) { router.replace(`/documents/${documentId}/processing`); return; }
    setPayload(result); setData(result.extraction.data); latestData.current = result.extraction.data; lastSaved.current = JSON.stringify(result.extraction.data);
    setEditing(result.document.status !== "approved"); hydrated.current = true;
  }, [documentId, router]);

  useEffect(() => {
    // Initial remote data hydration is intentionally owned by this client workspace.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load().catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load the document."));
  }, [load]);
  const fields = useMemo(() => data ? fieldsFor(data) : [], [data]);
  const selected = fields.find((item) => item.id === selectedId) ?? fields.find((item) => item.field.value) ?? fields[0];
  useEffect(() => { latestData.current = data; }, [data]);

  const save = useCallback(async (reason = "autosave") => {
    if (!latestData.current || !editing) return false;
    setSaveState("saving");
    try {
      const reviewed = prepareReviewedExtraction(latestData.current);
      const response = await fetch(`/api/documents/${documentId}/extraction`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: reviewed, reason }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Save failed.");
      latestData.current = result.extraction; lastSaved.current = JSON.stringify(result.extraction); setData(result.extraction); setSaveState("saved"); setError(""); return true;
    } catch (cause) { setSaveState("error"); setError(cause instanceof Error ? cause.message : "Save failed."); return false; }
  }, [documentId, editing]);

  useEffect(() => {
    if (!hydrated.current || !data || !editing || JSON.stringify(data) === lastSaved.current) return;
    const timer = window.setTimeout(() => void save("autosave"), 900);
    return () => window.clearTimeout(timer);
  }, [data, editing, save]);

  const select = (field: FieldRef) => { setSelectedId(field.id); setMobileTab("details"); const anchor = field.field.sourceAnchors[0]; if (anchor) setPage(anchor.page - 1); };
  const updateSelected = (change: (field: ReviewedField) => ReviewedField) => { if (data && selected) setData(updateAtPath(data, selected.path, change)); };
  const move = (fieldId: string, section: string) => {
    if (!data) return; const field = fields.find((item) => item.id === fieldId); if (!field || field.section === section) return;
    if (field.additionalIndex !== undefined) {
      const clone = structuredClone(data); clone.additional_fields[field.additionalIndex].section = section; clone.additional_fields[field.additionalIndex].modifiedBy = "user"; setData(clone); return;
    }
    const clone = structuredClone(data);
    clone.additional_fields.push({ id: crypto.randomUUID(), section, label: field.label, value: field.field.value, originalValue: field.field.originalValue, language: field.language ?? "", confidence: field.field.confidence, verified: field.field.verified, sourceAnchors: field.field.sourceAnchors, modifiedBy: "user" });
    setData(updateAtPath(clone, field.path, (value) => ({ ...value, value: null, verified: true, modifiedBy: "user" })));
  };
  const addField = (section: string) => { if (!data) return; const clone = structuredClone(data); const id = crypto.randomUUID(); clone.additional_fields.push({ id, section, label: "New field", value: null, originalValue: null, language: "", confidence: 1, verified: true, sourceAnchors: [], modifiedBy: "user" }); setShowEmpty(true); setData(clone); setSelectedId(id); setMobileTab("details"); };

  const approve = async () => { if (!(await save("manual"))) return; setBusy("approve"); try { const response = await fetch(`/api/documents/${documentId}/approve`, { method: "POST" }); const result = await response.json(); if (!response.ok) throw new Error(result.error?.message ?? "Approval failed."); setEditing(false); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Approval failed."); } finally { setBusy(""); } };
  const retry = async () => { setBusy("retry"); try { const response = await fetch(`/api/documents/${documentId}/extract?force=true`, { method: "POST" }); const result = await response.json(); if (!response.ok) throw new Error(result.error?.message ?? "Extraction could not be queued."); router.push(`/documents/${documentId}/processing`); } catch (cause) { setError(cause instanceof Error ? cause.message : "Retry failed."); } finally { setBusy(""); } };
  const download = async (format: string) => { setBusy(format); try { const response = await fetch(`/api/documents/${documentId}/export?format=${format}`, { method: "POST" }); if (!response.ok) { const result = await response.json(); throw new Error(result.error?.message ?? "Export failed."); } const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `${documentId}.${format}`; anchor.click(); URL.revokeObjectURL(url); } catch (cause) { setError(cause instanceof Error ? cause.message : "Export failed."); } finally { setBusy(""); } };

  if (error && !payload) return <div className="mx-auto max-w-xl p-10 text-center"><AlertCircle className="mx-auto text-red-600" size={30} /><h1 className="mt-4 text-xl font-bold">Unable to open review</h1><p className="mt-2 text-sm text-slate-600">{error}</p></div>;
  if (!payload || !data) return <div className="grid min-h-[70vh] place-items-center"><LoaderCircle className="animate-spin text-sky-800" size={32} /></div>;
  const reviewedCount = fields.filter((item) => item.field.verified).length;
  const progress = fields.length ? Math.round((reviewedCount / fields.length) * 100) : 100;
  return <div className="flex h-[calc(100vh-65px)] min-h-[680px] flex-col bg-white">
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 px-4"><div className="min-w-0"><span className="text-sm font-bold text-slate-900">Review & export</span><span className="mx-3 text-slate-300">|</span><span className="text-xs text-slate-600">Document: <span className="font-semibold">{payload.document.filename}</span></span></div><button type="button" disabled={Boolean(busy)} onClick={retry} className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"><RefreshCw size={14} /> Re-run</button></header>
    <div className="flex shrink-0 border-b border-slate-200 lg:hidden">{(["queue", "source", "details"] as const).map((tab) => <button key={tab} type="button" onClick={() => setMobileTab(tab)} className={`flex-1 border-b-2 px-3 py-2 text-xs font-bold capitalize ${mobileTab === tab ? "border-sky-700 text-sky-800" : "border-transparent text-slate-500"}`}>{tab}</button>)}</div>
    <main className="grid min-h-0 flex-1 lg:grid-cols-[290px_minmax(480px,1fr)_390px]">
      <div className={`${mobileTab === "queue" ? "block" : "hidden"} min-h-0 lg:block`}><ConfidenceQueue fields={fields} selectedId={selected?.id ?? ""} showEmpty={showEmpty} onSelect={select} onToggleEmpty={() => setShowEmpty((value) => !value)} onMove={move} onAdd={addField} /></div>
      <div className={`${mobileTab === "source" ? "block" : "hidden"} min-h-0 lg:block`}><SourceViewer payload={payload} fields={fields} selected={selected} page={page} onPage={setPage} onSelect={select} /></div>
      <div className={`${mobileTab === "details" ? "block" : "hidden"} min-h-0 border-l border-slate-200 lg:block`}><FieldDetails field={selected} disabled={!editing || Boolean(busy)} onChange={(value) => updateSelected((field) => ({ ...field, value, modifiedBy: "user", verified: value !== field.originalValue || field.verified }))} onMove={(section) => selected && move(selected.id, section)} onVerify={(verified) => updateSelected((field) => ({ ...field, verified, modifiedBy: "user" }))} /></div>
    </main>
    <footer className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,.06)]">
      <div className="flex items-center gap-4"><div className="relative grid size-10 place-items-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">{progress}%</div><div><p className="text-xs font-bold text-slate-800">{reviewedCount} of {fields.length} fields reviewed</p><p className={`mt-0.5 text-[10px] ${saveState === "error" ? "text-red-700" : "text-slate-500"}`}>{saveState === "saving" ? "Saving draft…" : saveState === "saved" ? "All changes saved" : saveState === "error" ? "Autosave failed" : "Draft autosave enabled"}</p></div></div>
      {error && <div role="alert" className="flex items-center gap-1.5 text-xs font-semibold text-red-700"><AlertCircle size={14} />{error}</div>}
      <div className="flex flex-wrap items-center gap-2">{payload.document.status === "approved" && !editing ? <><span className="mr-2 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700"><CheckCircle2 size={16} /> Approved</span>{[["fhir", "FHIR", FileJson2], ["hl7", "HL7", FileText], ["csv", "CSV", FileText], ["pdf", "PDF", FileText], ["docx", "DOCX", FileText]].map(([format, label, Icon]) => <button key={String(format)} type="button" onClick={() => download(String(format))} className="focus-ring inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Icon size={14} />{String(label)}<Download size={11} /></button>)}<button type="button" onClick={() => setEditing(true)} className="focus-ring rounded-md bg-sky-800 px-3 py-2 text-xs font-bold text-white">Edit data</button></> : <><button type="button" disabled={saveState === "saving" || Boolean(busy)} onClick={() => void save("manual")} className="focus-ring inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700"><Save size={14} /> Save now</button><button type="button" disabled={Boolean(busy)} onClick={approve} className="focus-ring inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">{busy === "approve" ? <LoaderCircle className="animate-spin" size={14} /> : <ShieldCheck size={14} />} Approve reviewed data</button></>}</div>
    </footer>
  </div>;
}
