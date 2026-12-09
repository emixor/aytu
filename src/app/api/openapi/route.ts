import { NextResponse } from "next/server";
import { AYTU_OPENAPI } from "@/lib/openapi";

export const dynamic = "force-dynamic";

/**
 * GET /api/openapi — the OpenAPI 3.0 specification for the public AYTU+ API
 * (consumed by the Swagger UI at /api/docs and by API clients).
 */
export async function GET() {
  return NextResponse.json(AYTU_OPENAPI, {
    headers: {
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
