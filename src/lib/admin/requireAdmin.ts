import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { isSiteMediaAdmin } from "@/lib/auth/siteAdmin";
import type { User } from "@/lib/db/queries/users";

/** Same check as the inline `assertAdmin()` in admin/user-plans. */
export async function requireAdmin(): Promise<
  { ok: true; user: User } | { ok: false; res: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user || !isSiteMediaAdmin(user)) {
    return {
      ok: false,
      res: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, user };
}

export async function readJsonObject(
  req: Request,
): Promise<Record<string, unknown> | null> {
  const body: unknown = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}
