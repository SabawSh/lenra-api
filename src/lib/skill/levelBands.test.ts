import assert from "node:assert/strict";
import { test } from "node:test";
import { priorFromEnglishLevel } from "@/lib/skill/constants";
import {
  englishLevelForSkill,
  SKILL_FOR_CHOSEN_LEVEL,
} from "@/lib/skill/levelBands";
import type { EnglishLevel } from "@/types/schema";

test("each chosen level restarts inside its own band", () => {
  for (const [level, skill] of Object.entries(SKILL_FOR_CHOSEN_LEVEL)) {
    assert.equal(englishLevelForSkill(skill), level as EnglishLevel);
  }
});

test("onboarding seed starts every level inside its own band", () => {
  for (const level of Object.keys(SKILL_FOR_CHOSEN_LEVEL) as EnglishLevel[]) {
    assert.equal(englishLevelForSkill(priorFromEnglishLevel(level)), level);
  }
});

test("band edges follow skillToDisplayLevel", () => {
  assert.equal(englishLevelForSkill(0), "beginner");
  assert.equal(englishLevelForSkill(29.9), "beginner");
  assert.equal(englishLevelForSkill(30), "elementary");
  assert.equal(englishLevelForSkill(59.9), "intermediate");
  assert.equal(englishLevelForSkill(74.9), "upperIntermediate");
  assert.equal(englishLevelForSkill(75), "advanced");
  assert.equal(englishLevelForSkill(100), "advanced");
});
