"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, FileSearch, Languages, LoaderCircle, RefreshCw, ScanText } from "lucide-react";

type Job = { id: string; status: string; stage: string; progress: number; error_message: string | null; batches?: Array<{ id: string; start_page: number; end_page: number; status: string; attempts: number; error_message: string | null }> };

export function ProcessingScreen({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [filename, setFilename] = useState("Healthcare document");
  const [job, setJob] = useState<Job | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/documents/${documentId}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error?.message ?? "Document not found.");
    setFilename(payload.document.filename);
    if (["review", "approved"].includes(payload.document.status)) { router.replace(`/documents/${documentId}/review`); return; }
    if (!payload.job && payload.document.status === "uploaded") {
      const queued = await fetch(`/api/documents/${documentId}/extract`, { method: "POST" });
      const result = await queued.json();
      if (!queued.ok) throw new Error(result.error?.message ?? "Unable to queue extraction.");
      setJob({ id: result.job_id, status: "queued", stage: "queued", progress: 0, error_message: null });
      return;
    }
    setJob(payload.job); setMessage(payload.document.error_message ?? payload.job?.error_message ?? "");
  }, [documentId, router]);

  useEffect(() => { let active = true; const poll = async () => { try { if (active) await load(); } catch (cause) { if (active) setMessage(cause instanceof Error ? cause.message : "Unable to load processing status."); } }; void poll(); const timer = window.setInterval(() => void poll(), 1500); return () => { active = false; window.clearInterval(timer); }; }, [load]);

  const retry = async () => {
    if (!job) return;
    setMessage("");
    const response = await fetch(`/api/jobs/${job.id}/retry`, { method: "POST" });
    const payload = await response.json();
    if (!response.ok) { setMessage(payload.error?.message ?? "Retry failed."); return; }
    setJob(payload.job);
  };
  const failed = job?.status === "failed" || Boolean(message && !job);
  const stageIndex = job?.stage === "rendering" ? 0 : job?.stage === "extracting" ? 1 : job?.stage === "merging" || job?.stage === "completed" ? 2 : -1;
  const stages = [
    { icon: FileSearch, title: "Preparing pages", detail: "Rendering and normalizing up to 50 pages" },
    { icon: ScanText, title: "Reading handwriting in page batches", detail: "Four pages per request with durable retries" },
    { icon: Languages, title: "Merging structured clinical data", detail: "Preserving source locations, language, and confidence" },
  ];
  return <div className="mx-auto max-w-2xl px-5 py-14 text-center">
    <div className={`mx-auto grid size-16 place-items-center rounded-2xl ${failed ? "bg-red-100 text-red-700" : "bg-sky-100 text-sky-800"}`}>{failed ? <AlertTriangle size={30} /> : <LoaderCircle className="animate-spin" size={30} />}</div>
    <p className="mt-6 text-sm font-semibold text-slate-500">{filename}</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{failed ? "Processing needs attention" : "Building a review-ready record"}</h1>
    <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-600">{failed ? message || job?.error_message : "Processing continues in the background. You can leave this page and return without losing completed batches."}</p>
    <div className="mt-7"><div className="flex items-center justify-between text-xs font-bold text-slate-600"><span className="capitalize">{job?.stage ?? "queued"}</span><span>{job?.progress ?? 0}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-sky-700 transition-all" style={{ width: `${job?.progress ?? 0}%` }} /></div></div>
    {failed ? <button type="button" onClick={retry} className="focus-ring mt-7 inline-flex items-center gap-2 rounded-lg bg-sky-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-900"><RefreshCw size={16} /> Retry failed batches</button> : <div className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm">{stages.map((stage, index) => { const Icon = stage.icon; const complete = stageIndex > index; const active = stageIndex === index; return <div key={stage.title} className="flex items-center gap-4 border-b border-slate-100 p-5 last:border-b-0"><span className={`grid size-10 place-items-center rounded-lg ${active ? "bg-sky-100 text-sky-800" : complete ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"}`}><Icon size={20} /></span><span className="flex-1"><span className="block text-sm font-bold text-slate-900">{stage.title}</span><span className="mt-0.5 block text-xs text-slate-500">{stage.detail}</span></span>{complete ? <Check className="text-emerald-700" size={19} /> : active ? <span className="size-2 animate-pulse rounded-full bg-sky-600" /> : null}</div>; })}</div>}
    {job?.batches?.length ? <p className="mt-4 text-xs text-slate-500">{job.batches.filter((batch) => batch.status === "completed").length} of {job.batches.length} page batches complete</p> : null}
  </div>;
}
