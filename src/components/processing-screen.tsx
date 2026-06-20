"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, FileSearch, Languages, LoaderCircle, RefreshCw, ScanText } from "lucide-react";

type Status = "loading" | "processing" | "failed";

export function ProcessingScreen({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("loading");
  const [filename, setFilename] = useState("Healthcare document");
  const [message, setMessage] = useState("");

  const beginExtraction = useCallback(async (force = false) => {
    setStatus("processing");
    setMessage("");
    try {
      const response = await fetch(`/api/documents/${documentId}/extract${force ? "?force=true" : ""}`, {
        method: "POST",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Extraction failed.");
      router.replace(`/documents/${documentId}/review`);
    } catch (cause) {
      setStatus("failed");
      setMessage(cause instanceof Error ? cause.message : "Extraction failed.");
    }
  }, [documentId, router]);

  useEffect(() => {
    let active = true;
    fetch(`/api/documents/${documentId}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error?.message ?? "Document not found.");
        if (!active) return;
        setFilename(payload.document.filename);
        if (["review", "approved"].includes(payload.document.status)) {
          router.replace(`/documents/${documentId}/review`);
        } else if (payload.document.status === "uploaded") {
          void beginExtraction();
        } else if (payload.document.status === "processing") {
          setStatus("processing");
          window.setTimeout(() => window.location.reload(), 1500);
        } else {
          setStatus("failed");
          setMessage(payload.document.error_message ?? "Processing failed.");
        }
      })
      .catch((cause) => {
        if (!active) return;
        setStatus("failed");
        setMessage(cause instanceof Error ? cause.message : "Unable to load the document.");
      });
    return () => { active = false; };
  }, [beginExtraction, documentId, router]);

  const stages = [
    { icon: FileSearch, title: "Preparing pages", detail: "Rendering and normalizing the source document" },
    { icon: ScanText, title: "Reading every field", detail: "Transcribing typed and handwritten content" },
    { icon: Languages, title: "Structuring clinical data", detail: "Preserving English and French values with confidence" },
  ];

  return (
    <div className="mx-auto max-w-2xl px-5 py-14 text-center">
      <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-sky-100 text-sky-800">
        {status === "failed" ? <AlertTriangle size={30} /> : <LoaderCircle className="animate-spin" size={30} />}
      </div>
      <p className="mt-6 text-sm font-semibold text-slate-500">{filename}</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
        {status === "failed" ? "Processing needs attention" : "Building a review-ready record"}
      </h1>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-600">
        {status === "failed"
          ? message
          : "All pages are sent in one secure extraction request. Nothing is approved or exportable until you review it."}
      </p>
      {status === "failed" ? (
        <button
          type="button"
          onClick={() => beginExtraction(true)}
          className="focus-ring mt-7 inline-flex items-center gap-2 rounded-lg bg-sky-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-900"
        >
          <RefreshCw size={16} /> Retry extraction
        </button>
      ) : (
        <div className="mt-10 overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm">
          {stages.map((stage, index) => {
            const Icon = stage.icon;
            return (
              <div key={stage.title} className="flex items-center gap-4 border-b border-slate-100 p-5 last:border-b-0">
                <span className="grid size-10 place-items-center rounded-lg bg-slate-100 text-sky-800">
                  <Icon size={20} />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-bold text-slate-900">{stage.title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{stage.detail}</span>
                </span>
                {index === 0 ? <Check className="text-teal-700" size={19} /> : <span className="size-2 animate-pulse rounded-full bg-sky-600" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
