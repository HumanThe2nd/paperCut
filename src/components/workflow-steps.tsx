import { Check } from "lucide-react";

const steps = ["Upload", "Process", "Review & export"];

export function WorkflowSteps({ active }: { active: 0 | 1 | 2 }) {
  return (
    <ol className="flex items-center" aria-label="Document workflow">
      {steps.map((step, index) => (
        <li key={step} className="flex items-center">
          {index > 0 && <span className={`mx-2 h-px w-8 sm:w-14 ${index <= active ? "bg-teal-600" : "bg-slate-300"}`} />}
          <div className="flex items-center gap-2">
            <span
              className={`grid size-7 place-items-center rounded-full text-xs font-bold ${
                index < active
                  ? "bg-teal-700 text-white"
                  : index === active
                    ? "bg-sky-800 text-white ring-4 ring-sky-100"
                    : "bg-slate-200 text-slate-500"
              }`}
            >
              {index < active ? <Check size={14} strokeWidth={3} /> : index + 1}
            </span>
            <span className={`hidden text-sm font-semibold sm:block ${index === active ? "text-slate-900" : "text-slate-500"}`}>
              {step}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}
