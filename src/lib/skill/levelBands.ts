import type { EnglishLevel } from "@/types/schema";
import { ENGLISH_LEVEL_SKILL_PRIOR } from "@/lib/skill/constants";
import {
  skillToDisplayLevel,
  type AdaptiveTeacherDisplayLevel,
} from "@/lib/skill/adaptiveTeacherDecision";

/**
 * The level a learner sees (Settings, level-change modal) is the band their
 * measured `overall_skill` falls in — the same bands as `skillToDisplayLevel`.
 * The frontend mirrors these thresholds in `helper/englishLevel.ts`.
 */
const DISPLAY_TO_ENGLISH_LEVEL: Record<AdaptiveTeacherDisplayLevel, EnglishLevel> = {
  Beginner: "beginner",
  Elementary: "elementary",
  Intermediate: "intermediate",
  "Upper Intermediate": "upperIntermediate",
  Advanced: "advanced",
};

export function englishLevelForSkill(skill: number): EnglishLevel {
  return DISPLAY_TO_ENGLISH_LEVEL[skillToDisplayLevel(skill)];
}

/**
 * Skill a learner restarts from when they pick a level by hand in Settings:
 * the same band-middle start as onboarding.
 */
export const SKILL_FOR_CHOSEN_LEVEL: Record<EnglishLevel, number> =
  ENGLISH_LEVEL_SKILL_PRIOR;
