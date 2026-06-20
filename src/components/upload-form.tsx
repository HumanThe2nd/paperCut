"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, FileImage, FileText, ShieldCheck, UploadCloud, X } from "lucide-react";

const accepted = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

export function UploadForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const choose = (candidate?: File) => {
    setError("");
    if (!candidate) return;
    if (!accepted.includes(candidate.type)) {
      setError("Choose a PDF, PNG, JPEG, or WebP document.");
      return;
    }
    setFile(candidate);
  };

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    setError("");
    const body = new FormData();
    body.append("file", file);
    try {
      const response = await fetch("/api/documents", { method: "POST", body });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Upload failed.");
      router.push(`/documents/${payload.document_id}/processing`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed.");
      setUploading(false);
    }
  };

  return (
    <div className="w-full max-w-2xl">
      <div
        className={`relative rounded-2xl border-2 border-dashed bg-white p-8 text-center transition sm:p-12 ${
          dragging ? "border-sky-600 bg-sky-50" : "border-slate-300 hover:border-sky-500"
        }`}
        onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          choose(event.dataTransfer.files[0]);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp"
          className="sr-only"
          onChange={(event) => choose(event.target.files?.[0])}
        />
        <div className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-sky-100 text-sky-800">
          <UploadCloud size={28} />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Drop a healthcare document here</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
          Upload a scanned PDF or a phone photo. Typed, handwritten, English, French, and mixed-language forms are supported.
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="focus-ring mt-6 rounded-lg bg-sky-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-900"
        >
          Choose document
        </button>
        <p className="mt-4 text-xs font-medium text-slate-400">PDF · PNG · JPG · WEBP</p>
      </div>

      {file && (
        <div className="mt-4 flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-slate-100 text-sky-800">
            {file.type === "application/pdf" ? <FileText size={22} /> : <FileImage size={22} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-900">{file.name}</p>
            <p className="mt-0.5 text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
          </div>
          <button
            type="button"
            aria-label="Remove document"
            className="focus-ring rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            onClick={() => setFile(null)}
          >
            <X size={18} />
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={upload}
            className="focus-ring rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "Upload & process"}
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 shrink-0" size={17} /> {error}
        </div>
      )}
      <div className="mt-6 flex items-start gap-3 rounded-xl bg-slate-200/50 p-4 text-sm text-slate-600">
        <ShieldCheck className="mt-0.5 shrink-0 text-teal-700" size={18} />
        Files stay on this computer. Use only synthetic data in this demo; it is not configured for real patient information.
      </div>
    </div>
  );
}
