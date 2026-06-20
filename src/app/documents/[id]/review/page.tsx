import { AppHeader } from "@/components/app-header";
import { ReviewWorkspace } from "@/components/review-workspace";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="min-h-screen bg-white">
      <AppHeader />
      <ReviewWorkspace documentId={id} />
    </div>
  );
}
