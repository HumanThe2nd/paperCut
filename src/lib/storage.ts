import "server-only";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ApiError } from "./api";

const execFileAsync = promisify(execFile);

export const storageRoot = path.resolve(
  /* turbopackIgnore: true */ process.cwd(),
  process.env.STORAGE_DIR ?? "./storage",
);
export const uploadRoot = path.join(storageRoot, "uploads");
export const exportRoot = path.join(storageRoot, "exports");

export type SupportedFile = {
  mime: "application/pdf" | "image/png" | "image/jpeg" | "image/webp";
  extension: "pdf" | "png" | "jpg" | "webp";
};

export async function ensureStorage() {
  await Promise.all([
    mkdir(uploadRoot, { recursive: true }),
    mkdir(exportRoot, { recursive: true }),
  ]);
}

export function detectFileType(buffer: Buffer): SupportedFile {
  if (buffer.subarray(0, 5).toString() === "%PDF-") {
    return { mime: "application/pdf", extension: "pdf" };
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: "image/png", extension: "png" };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }
  if (buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP") {
    return { mime: "image/webp", extension: "webp" };
  }
  throw new ApiError(415, "Upload a PDF, PNG, JPEG, or WebP file.", "UNSUPPORTED_FILE");
}

export async function ingestFile(id: string, file: File) {
  await ensureStorage();
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length === 0) throw new ApiError(400, "The uploaded file is empty.", "EMPTY_FILE");
  const type = detectFileType(bytes);
  const sourcePath = path.join(uploadRoot, `${id}.${type.extension}`);
  const pageDirectory = path.join(uploadRoot, id);
  await mkdir(pageDirectory, { recursive: true });
  await writeFile(sourcePath, bytes);

  try {
    if (type.mime === "application/pdf") {
      const prefix = path.join(pageDirectory, "rendered-page");
      await execFileAsync("pdftoppm", ["-png", "-r", "200", sourcePath, prefix], {
        maxBuffer: 10 * 1024 * 1024,
      });
      const rendered = (await readdir(pageDirectory))
        .filter((name) => name.startsWith("rendered-page-") && name.endsWith(".png"))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (rendered.length === 0) throw new Error("PDF conversion produced no pages.");
      for (const [index, name] of rendered.entries()) {
        await rename(
          path.join(pageDirectory, name),
          path.join(pageDirectory, `page-${String(index + 1).padStart(3, "0")}.png`),
        );
      }
      return { sourcePath, type, pageCount: rendered.length };
    }

    await sharp(bytes)
      .rotate()
      .flatten({ background: "#ffffff" })
      .png()
      .toFile(path.join(pageDirectory, "page-001.png"));
    return { sourcePath, type, pageCount: 1 };
  } catch (error) {
    await Promise.allSettled([rm(sourcePath, { force: true }), rm(pageDirectory, { recursive: true, force: true })]);
    if (error instanceof ApiError) throw error;
    const message = error instanceof Error ? error.message : "Document conversion failed.";
    throw new ApiError(422, message, "DOCUMENT_CONVERSION_FAILED");
  }
}

export function pagePath(id: string, page: number) {
  return path.join(uploadRoot, id, `page-${String(page).padStart(3, "0")}.png`);
}

export async function readPage(id: string, page: number) {
  try {
    return await readFile(pagePath(id, page));
  } catch {
    throw new ApiError(404, "Document page not found.", "PAGE_NOT_FOUND");
  }
}

export async function listPagePaths(id: string) {
  const directory = path.join(uploadRoot, id);
  const names = (await readdir(directory))
    .filter((name) => /^page-\d{3}\.png$/.test(name))
    .sort();
  return names.map((name) => path.join(directory, name));
}

export async function writeExport(documentId: string, extension: string, data: Buffer | string) {
  await ensureStorage();
  const filepath = path.join(exportRoot, `${documentId}.${extension}`);
  await writeFile(filepath, data);
  return filepath;
}

export async function removeDocumentExports(documentId: string) {
  const names = await readdir(exportRoot).catch(() => [] as string[]);
  await Promise.all(
    names
      .filter((name) => name.startsWith(`${documentId}.`))
      .map((name) => rm(path.join(exportRoot, name), { force: true })),
  );
}

export async function removeUploadedDocument(documentId: string, sourcePath: string) {
  await Promise.allSettled([
    rm(sourcePath, { force: true }),
    rm(path.join(uploadRoot, documentId), { recursive: true, force: true }),
  ]);
}

export async function fileExists(filepath: string) {
  return stat(filepath).then(() => true).catch(() => false);
}
