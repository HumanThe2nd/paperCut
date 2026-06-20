import { AppHeader } from "@/components/app-header";
import { ProcessingScreen } from "@/components/processing-screen";
import { WorkflowSteps } from "@/components/workflow-steps";

export default async function ProcessingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="min-h-screen">
      <AppHeader />
      <div className="mx-auto flex max-w-6xl justify-center px-5 pt-7">
        <WorkflowSteps active={1} />
      </div>
      <ProcessingScreen documentId={id} />
    </div>
  );
}
