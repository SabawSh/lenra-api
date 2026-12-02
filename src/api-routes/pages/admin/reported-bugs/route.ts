import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { isSiteMediaAdmin } from "@/lib/auth/siteAdmin";
import {
  LEARNING_BUG_REPORT_CATEGORIES,
  LEARNING_BUG_REPORT_STATUSES,
  type LearningBugReportCategory,
  type LearningBugReportStatus,
} from "@/lib/learning/bugReports";
import { listLearningBugReportsForAdmin } from "@/lib/db/queries/learningBugReports";

export const runtime = "nodejs";

function pickEnum<T extends string>(
  value: string | null,
  allowed: readonly T[],
): T | "all" {
  return value && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : "all";
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !isSiteMediaAdmin(user)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const limitRaw = Number(params.get("limit"));
  const reports = await listLearningBugReportsForAdmin({
    query: params.get("q") ?? undefined,
    category: pickEnum<LearningBugReportCategory>(
      params.get("category"),
      LEARNING_BUG_REPORT_CATEGORIES,
    ),
    status: pickEnum<LearningBugReportStatus>(
      params.get("status"),
      LEARNING_BUG_REPORT_STATUSES,
    ),
    limit: Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : undefined,
  });
  return NextResponse.json(JSON.parse(JSON.stringify({ reports })));
}
