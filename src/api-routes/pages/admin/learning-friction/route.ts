import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { isSiteMediaAdmin } from "@/lib/auth/siteAdmin";
import { isMissingTableError } from "@/lib/db/queries/adminAuditLog";
import { getAdminFrictionReport } from "@/lib/db/queries/learningFrictionEvents";

export const runtime = "nodejs";

/** Admin "stuck learners" report (`learning_friction_events`). */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !isSiteMediaAdmin(user)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const daysRaw = Number(new URL(request.url).searchParams.get("days"));
  const days =
    Number.isFinite(daysRaw) && daysRaw > 0 ? Math.min(90, Math.floor(daysRaw)) : 7;

  try {
    const report = await getAdminFrictionReport({ days });
    return NextResponse.json(
      JSON.parse(JSON.stringify({ ...report, days, tableMissing: false })),
    );
  } catch (err) {
    if (isMissingTableError(err)) {
      return NextResponse.json({
        clips: [],
        mic: [],
        estimate: [],
        truncated: false,
        days,
        tableMissing: true,
      });
    }
    throw err;
  }
}
