import { trialDays } from "@/lib/payments/access";
import {
  ADMIN_USER_ACTIVE_FILTERS,
  ADMIN_USER_PLAN_FILTERS,
  ADMIN_USER_SORTS,
  type AdminUserSearchParams,
} from "@/lib/db/queries/users";

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function positiveInt(value: string | null): number | undefined {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/** Query string → `searchUsersForAdmin` params; unknown values are ignored. */
export function parseAdminUserSearchParams(
  sp: URLSearchParams,
): AdminUserSearchParams {
  const suspended = sp.get("suspended");
  return {
    query: sp.get("q") ?? undefined,
    plan: pick(sp.get("plan"), ADMIN_USER_PLAN_FILTERS),
    active: pick(sp.get("active"), ADMIN_USER_ACTIVE_FILTERS),
    suspended: suspended === "yes" ? true : suspended === "no" ? false : undefined,
    sort: pick(sp.get("sort"), ADMIN_USER_SORTS),
    page: positiveInt(sp.get("page")),
    pageSize: positiveInt(sp.get("pageSize")),
    trialDays: trialDays(),
  };
}
