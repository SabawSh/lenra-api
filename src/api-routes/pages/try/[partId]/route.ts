import { NextResponse } from "next/server";
import { isContentIdParam } from "@/lib/ids/contentId";
import { getTryClipContent } from "@/lib/landing/getTryClipContent";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ partId: string }> };

/**
 * GET /api/pages/try/{partId} — public (no sign-in): one clip for the
 * frontend `/try/<partId>` page. 404 when the clip is not playable.
 */
export async function GET(_req: Request, { params }: Ctx) {
  const { partId } = await params;
  if (!isContentIdParam(partId)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const content = await getTryClipContent(partId);
  if (!content) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json(JSON.parse(JSON.stringify(content)), {
    headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
  });
}
