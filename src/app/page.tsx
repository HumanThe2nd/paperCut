import { AppHeader } from "@/components/app-header";
import { UploadForm } from "@/components/upload-form";
import { WorkflowSteps } from "@/components/workflow-steps";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main>
        <div className="mx-auto flex max-w-6xl justify-center px-5 pt-7">
          <WorkflowSteps active={0} />
        </div>
        <section className="mx-auto flex max-w-6xl flex-col items-center px-5 pb-16 pt-12 text-center sm:pt-16">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Document intelligence · Human verified</p>
          <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            Turn difficult healthcare forms into data you can trust.
          </h1>
          <p className="mb-9 mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            Transcribe handwriting, preserve bilingual clinical content, review every field, then export interoperable data.
          </p>
          <UploadForm />
        </section>
      </main>
    </div>
  );
}
