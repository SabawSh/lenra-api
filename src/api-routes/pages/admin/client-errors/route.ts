import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { isSiteMediaAdmin } from "@/lib/auth/siteAdmin";
import { CLIENT_ERROR_KINDS } from "@/lib/clientErrors/clientErrorInput";
import { isMissingTableError } from "@/lib/db/queries/adminAuditLog";
import { listClientErrorGroupsForAdmin } from "@/lib/db/queries/clientErrors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !isSiteMediaAdmin(user)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const daysRaw = Number(params.get("days"));
  const days = Number.isFinite(daysRaw) && daysRaw > 0 ? daysRaw : 7;
  const kindRaw = params.get("kind");
  const kind =
    kindRaw && (CLIENT_ERROR_KINDS as readonly string[]).includes(kindRaw)
      ? kindRaw
      : null;

  try {
    const groups = await listClientErrorGroupsForAdmin({ days, kind });
    return NextResponse.json(
      JSON.parse(JSON.stringify({ groups, days, kind, tableMissing: false })),
    );
  } catch (err) {
    if (isMissingTableError(err)) {
      return NextResponse.json({ groups: [], days, kind, tableMissing: true });
    }
    throw err;
  }
}
