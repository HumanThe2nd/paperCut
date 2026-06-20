import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { extractionRevisions } from "@/db/schema";
import { apiError, assertUuid } from "@/lib/api";
import { requireDocument } from "@/lib/documents";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = assertUuid((await params).id);
    await requireDocument(id);
    const rows = await db.query.extractionRevisions.findMany({
      where: eq(extractionRevisions.documentId, id),
      orderBy: [desc(extractionRevisions.createdAt)],
      limit: 25,
    });
    return Response.json({ revisions: rows.map((row) => ({ id: row.id, reason: row.reason, created_at: row.createdAt.toISOString() })) });
  } catch (error) {
    return apiError(error);
  }
}
