import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Liveness/readiness probe. Checks DB connectivity. */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: "up", ts: new Date().toISOString() });
  } catch {
    return NextResponse.json(
      { status: "degraded", db: "down", ts: new Date().toISOString() },
      { status: 503 },
    );
  }
}
