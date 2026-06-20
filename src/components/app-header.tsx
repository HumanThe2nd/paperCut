import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { BrandLogo } from "./brand-logo";

export function AppHeader() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-5 lg:px-8">
        <Link href="/" className="focus-ring flex items-center gap-3 rounded-md" aria-label="PaperCut home">
          <BrandLogo compact />
          <span>
            <span className="block text-[15px] font-bold tracking-tight text-slate-900">PaperCut</span>
            <span className="block text-[11px] font-medium tracking-wide text-slate-500">CLINICAL DATA REVIEW</span>
          </span>
        </Link>
        <div className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
          <LockKeyhole size={13} /> Secure demo · synthetic data only
        </div>
      </div>
    </header>
  );
}
