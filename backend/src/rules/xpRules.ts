export const XP_REWARDS = {
  LEARNER_SESSION_COMPLETE: 30,
  MENTOR_SESSION_COMPLETE: 50,
} as const;

export const XP_PER_LEVEL = 100;

export function calculateLevelFromXp(xpPoints: number): number {
  const safeXp = Math.max(0, Math.floor(xpPoints));
  return Math.floor(safeXp / XP_PER_LEVEL) + 1;
}

export interface XpAwardResult {
  previousXp: number;
  newXp: number;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
}

export function applyXpAward(currentXp: number, earnedXp: number): XpAwardResult {
  const previousXp = Math.max(0, Math.floor(currentXp));
  const previousLevel = calculateLevelFromXp(previousXp);
  const newXp = previousXp + Math.max(0, Math.floor(earnedXp));
  const newLevel = calculateLevelFromXp(newXp);

  return {
    previousXp,
    newXp,
    previousLevel,
    newLevel,
    leveledUp: newLevel > previousLevel,
  };
}
