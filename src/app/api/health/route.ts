import { sqlClient } from "@/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    await sqlClient`select 1`;
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "unhealthy" }, { status: 503 });
  }
}
