import { NextResponse } from "next/server";
import { getUserId } from "@/modules/auth/session";
import { exportUserData } from "@/modules/account/account.service";

export const runtime = "nodejs";

/** GET /api/account/export — download all of the signed-in user's data as JSON. */
export async function GET() {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const data = await exportUserData(userId);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="applypilot-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
