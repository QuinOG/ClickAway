function getMetricNumber(stats = {}, metricKey = "") {
  const rawValue = stats?.[metricKey]
  if (rawValue === null || rawValue === undefined || rawValue === "") return null
  const numericValue = Number(rawValue)
  return Number.isFinite(numericValue) ? Math.max(0, numericValue) : null
}

// Minimums so a short first round cannot clear the accuracy and clean-round goals.
export const ACCURACY_MIN_ATTEMPTS = 40
export const CLEAN_ROUND_MIN_HITS = 25

export const ACHIEVEMENT_CATEGORIES = [
  { key: "rounds", label: "Rounds", isCoreCategory: true },
  { key: "level", label: "Level", isCoreCategory: true },
  { key: "ranked", label: "Ranked", isCoreCategory: true },
  { key: "economy", label: "Economy", isCoreCategory: true },
  { key: "streak", label: "Streak", isCoreCategory: true },
  { key: "skill", label: "Skill", isCoreCategory: true },
  { key: "master", label: "Master", isCoreCategory: false },
]

export const DEFAULT_ACHIEVEMENT_CATEGORY_KEY = "rounds"

export const CORE_ACHIEVEMENT_CATEGORY_KEYS = ACHIEVEMENT_CATEGORIES
  .filter((category) => category.isCoreCategory)
  .map((category) => category.key)

export const ACHIEVEMENT_CATEGORY_LABELS = ACHIEVEMENT_CATEGORIES.reduce(
  (labelsByKey, category) => ({
    ...labelsByKey,
    [category.key]: category.label,
  }),
  {}
)

function getCategoryLabel(categoryKey = "") {
  return ACHIEVEMENT_CATEGORY_LABELS[categoryKey] ?? "General"
}

function createMetricAchievement({
  id,
  title,
  description,
  iconKey,
  metricKey,
  targetValue,
  categoryKey,
}) {
  const categoryLabel = getCategoryLabel(categoryKey)

  return {
    id,
    title,
    description,
    iconKey,
    metricKey,
    targetValue,
    categoryKey,
    categoryLabel,
    type: "metric",
    computeCurrent: (stats) => getMetricNumber(stats, metricKey),
  }
}

function createCategoryMasterAchievement(coreCategoryKey = "") {
  const coreCategoryLabel = getCategoryLabel(coreCategoryKey)

  return {
    id: `master-${coreCategoryKey}`,
    title: `${coreCategoryLabel} Master`,
    description: `Unlock all ${coreCategoryLabel} achievements.`,
    iconKey: "master",
    categoryKey: "master",
    categoryLabel: getCategoryLabel("master"),
    type: "categoryMaster",
    isCategoryMaster: true,
    masterCategoryKey: coreCategoryKey,
    masterCategoryLabel: coreCategoryLabel,
  }
}

function createMasterOfMastersAchievement() {
  return {
    id: "master-of-masters",
    title: "Master of Masters",
    description: "Unlock all category master achievements.",
    iconKey: "master",
    categoryKey: "master",
    categoryLabel: getCategoryLabel("master"),
    type: "masterOfMasters",
    isMasterOfMasters: true,
  }
}

function buildCoreCategoryAchievements(categoryKey = "", metricAchievements = []) {
  return metricAchievements.map((achievement) =>
    createMetricAchievement({
      ...achievement,
      categoryKey,
    })
  )
}

// Ids are stored in players' unlock lists, so they stay fixed when targets are retuned.
const CORE_CATEGORY_ACHIEVEMENT_DEFINITIONS = {
  rounds: [
    {
      id: "easy-rounds-1",
      title: "First Round",
      description: "Finish your first round.",
      iconKey: "rounds",
      metricKey: "totalRounds",
      targetValue: 1,
    },
    {
      id: "easy-rounds-10",
      title: "Session Builder",
      description: "Play 10 total rounds.",
      iconKey: "rounds",
      metricKey: "totalRounds",
      targetValue: 10,
    },
    {
      id: "hard-rounds-50",
      title: "Endurance Grind",
      description: "Play 50 total rounds.",
      iconKey: "rounds",
      metricKey: "totalRounds",
      targetValue: 50,
    },
    {
      id: "career-rounds-100",
      title: "Hundred Club",
      description: "Play 100 total rounds.",
      iconKey: "rounds",
      metricKey: "totalRounds",
      targetValue: 100,
    },
    {
      id: "career-rounds-250",
      title: "Routine Runner",
      description: "Play 250 total rounds.",
      iconKey: "rounds",
      metricKey: "totalRounds",
      targetValue: 250,
    },
  ],
  level: [
    {
      id: "easy-level-5",
      title: "Arena Regular",
      description: "Reach level 10.",
      iconKey: "level",
      metricKey: "level",
      targetValue: 10,
    },
    {
      id: "hard-level-15",
      title: "Arcade Operator",
      description: "Reach level 25.",
      iconKey: "level",
      metricKey: "level",
      targetValue: 25,
    },
    {
      id: "career-level-50",
      title: "Legacy Player",
      description: "Reach level 50.",
      iconKey: "level",
      metricKey: "level",
      targetValue: 50,
    },
    {
      id: "career-level-100",
      title: "Century Climber",
      description: "Reach level 100.",
      iconKey: "level",
      metricKey: "level",
      targetValue: 100,
    },
    {
      id: "career-level-250",
      title: "Ascended Veteran",
      description: "Reach level 250.",
      iconKey: "level",
      metricKey: "level",
      targetValue: 250,
    },
  ],
  ranked: [
    {
      id: "easy-ranked-1",
      title: "Placement Ready",
      description: "Play 1 ranked round.",
      iconKey: "ranked",
      metricKey: "rankedRounds",
      targetValue: 1,
    },
    {
      id: "hard-ranked-10",
      title: "Rank Ladder",
      description: "Play 10 ranked rounds.",
      iconKey: "ranked",
      metricKey: "rankedRounds",
      targetValue: 10,
    },
    {
      id: "hard-ranked-50",
      title: "Rank Specialist",
      description: "Play 50 ranked rounds.",
      iconKey: "ranked",
      metricKey: "rankedRounds",
      targetValue: 50,
    },
    {
      id: "career-ranked-100",
      title: "Queue Regular",
      description: "Play 100 ranked rounds.",
      iconKey: "ranked",
      metricKey: "rankedRounds",
      targetValue: 100,
    },
    {
      id: "career-ranked-250",
      title: "Rank Devotee",
      description: "Play 250 ranked rounds.",
      iconKey: "ranked",
      metricKey: "rankedRounds",
      targetValue: 250,
    },
  ],
  economy: [
    {
      id: "easy-coins-500",
      title: "Coin Collector",
      description: "Earn 500 total coins.",
      iconKey: "economy",
      metricKey: "totalCoinsEarned",
      targetValue: 500,
    },
    {
      id: "hard-coins-2000",
      title: "Stack Starter",
      description: "Earn 2,000 total coins.",
      iconKey: "economy",
      metricKey: "totalCoinsEarned",
      targetValue: 2000,
    },
    {
      id: "hard-coins-5000",
      title: "Vault Builder",
      description: "Earn 5,000 total coins.",
      iconKey: "economy",
      metricKey: "totalCoinsEarned",
      targetValue: 5000,
    },
    {
      id: "career-coins-25000",
      title: "Golden Vault",
      description: "Earn 25,000 total coins.",
      iconKey: "economy",
      metricKey: "totalCoinsEarned",
      targetValue: 25000,
    },
    {
      id: "career-coins-50000",
      title: "Treasury Keeper",
      description: "Earn 50,000 total coins.",
      iconKey: "economy",
      metricKey: "totalCoinsEarned",
      targetValue: 50000,
    },
  ],
  streak: [
    {
      id: "easy-streak-20",
      title: "Combo Starter",
      description: "Reach a highest streak of 40.",
      iconKey: "streak",
      metricKey: "bestStreak",
      targetValue: 40,
    },
    {
      id: "hard-streak-30",
      title: "Hot Hand",
      description: "Reach a highest streak of 50.",
      iconKey: "streak",
      metricKey: "bestStreak",
      targetValue: 50,
    },
    {
      id: "hard-streak-40",
      title: "Momentum Engine",
      description: "Reach a highest streak of 60.",
      iconKey: "streak",
      metricKey: "bestStreak",
      targetValue: 60,
    },
    {
      id: "career-streak-45",
      title: "Chain Keeper",
      description: "Reach a highest streak of 70.",
      iconKey: "streak",
      metricKey: "bestStreak",
      targetValue: 70,
    },
    {
      id: "career-streak-50",
      title: "Combo Crown",
      description: "Reach a highest streak of 80.",
      iconKey: "streak",
      metricKey: "bestStreak",
      targetValue: 80,
    },
  ],
  skill: [
    {
      id: "skill-clean-1",
      title: "Flawless",
      description: "Complete a round with 0 misses (25+ hits).",
      iconKey: "skill",
      metricKey: "cleanRounds",
      targetValue: 1,
    },
    {
      id: "skill-clean-10",
      title: "Precision Craft",
      description: "Complete 10 rounds with 0 misses (25+ hits).",
      iconKey: "skill",
      metricKey: "cleanRounds",
      targetValue: 10,
    },
    {
      id: "skill-clean-25",
      title: "Zero Fault",
      description: "Complete 25 rounds with 0 misses (25+ hits).",
      iconKey: "skill",
      metricKey: "cleanRounds",
      targetValue: 25,
    },
    {
      id: "skill-accuracy-90",
      title: "Sharp Eye",
      description: "Achieve 95%+ accuracy in a single round (40+ attempts).",
      iconKey: "skill",
      metricKey: "bestSingleRoundAccuracy",
      targetValue: 95,
    },
    {
      id: "skill-accuracy-95",
      title: "Precision Lock",
      description: "Achieve 98%+ accuracy in a single round (40+ attempts).",
      iconKey: "skill",
      metricKey: "bestSingleRoundAccuracy",
      targetValue: 98,
    },
    {
      id: "skill-ranked-streak-15",
      title: "Ranked Combo",
      description: "Reach a 15+ streak in a ranked round.",
      iconKey: "skill",
      metricKey: "bestRankedStreak",
      targetValue: 15,
    },
    {
      id: "skill-ranked-streak-25",
      title: "Ranked Commander",
      description: "Reach a 25+ streak in a ranked round.",
      iconKey: "skill",
      metricKey: "bestRankedStreak",
      targetValue: 25,
    },
    {
      id: "skill-consec-wins-3",
      title: "On a Roll",
      description: "Win 3 ranked rounds in a row.",
      iconKey: "skill",
      metricKey: "maxConsecutiveRankedWins",
      targetValue: 3,
    },
    {
      id: "skill-consec-wins-5",
      title: "Momentum",
      description: "Win 5 ranked rounds in a row.",
      iconKey: "skill",
      metricKey: "maxConsecutiveRankedWins",
      targetValue: 5,
    },
    {
      id: "skill-score-100",
      title: "High Roller",
      description: "Score 600 or more in a single round.",
      iconKey: "skill",
      metricKey: "bestSingleScore",
      targetValue: 600,
    },
    {
      id: "skill-score-200",
      title: "Four Figures",
      description: "Score 1,000 or more in a single round.",
      iconKey: "skill",
      metricKey: "bestSingleScore",
      targetValue: 1000,
    },
  ],
}

const CORE_ACHIEVEMENTS = CORE_ACHIEVEMENT_CATEGORY_KEYS.flatMap((categoryKey) =>
  buildCoreCategoryAchievements(
    categoryKey,
    CORE_CATEGORY_ACHIEVEMENT_DEFINITIONS[categoryKey] ?? []
  )
)

const CATEGORY_MASTER_ACHIEVEMENTS = CORE_ACHIEVEMENT_CATEGORY_KEYS.map((categoryKey) =>
  createCategoryMasterAchievement(categoryKey)
)

export const ACHIEVEMENTS = [
  ...CORE_ACHIEVEMENTS,
  ...CATEGORY_MASTER_ACHIEVEMENTS,
  createMasterOfMastersAchievement(),
]
