import path from "node:path";
import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { apiError, ApiError } from "@/lib/api";
import { ingestFile, removeUploadedDocument } from "@/lib/storage";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ApiError(400, "Choose a document to upload.", "FILE_REQUIRED");
    }
    const id = randomUUID();
    const result = await ingestFile(id, file);
    try {
      await db.insert(documents).values({
        id,
        filename: path.basename(file.name || `document.${result.type.extension}`),
        filepath: result.sourcePath,
        mime: result.type.mime,
        pageCount: result.pageCount,
        status: "uploaded",
      });
    } catch (error) {
      await removeUploadedDocument(id, result.sourcePath);
      throw error;
    }
    return Response.json(
      { document_id: id, status: "uploaded", page_count: result.pageCount },
      { status: 201 },
    );
  } catch (error) {
    return apiError(error);
  }
}
