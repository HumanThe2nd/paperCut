import { timingSafeEqual } from "node:crypto";
import { ApiError } from "./api";

export function requireIntegrationAuth(request: Request) {
  const expected = process.env.INTEGRATION_API_KEY;
  if (!expected) throw new ApiError(503, "INTEGRATION_API_KEY is not configured.", "INTEGRATION_NOT_CONFIGURED");
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.headers.get("x-api-key") ?? "";
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new ApiError(401, "A valid integration API key is required.", "UNAUTHORIZED");
  }
}
