import { apiError, ApiError, assertUuid } from "@/lib/api";
import { requireDocument } from "@/lib/documents";
import { readPage } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; page: string }> },
) {
  try {
    const values = await params;
    const id = assertUuid(values.id);
    const page = Number(values.page);
    const document = await requireDocument(id);
    if (!Number.isInteger(page) || page < 1 || page > document.pageCount) {
      throw new ApiError(404, "Document page not found.", "PAGE_NOT_FOUND");
    }
    const bytes = await readPage(id, page);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=3600",
        "Content-Disposition": `inline; filename=page-${page}.png`,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
