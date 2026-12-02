import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { isSiteMediaAdmin } from "@/lib/auth/siteAdmin";
import { parseAdminUserSearchParams } from "@/lib/admin/userSearchParams";
import { searchUsersForAdmin } from "@/lib/db/queries/users";

export const runtime = "nodejs";

/**
 * GET /api/pages/admin/users?q=&plan=&active=&suspended=&sort=&page=&pageSize=
 * Returns { users, total, page, pageSize }.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || !isSiteMediaAdmin(user)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const result = await searchUsersForAdmin(
    parseAdminUserSearchParams(new URL(req.url).searchParams),
  );
  return NextResponse.json(JSON.parse(JSON.stringify(result)));
}
