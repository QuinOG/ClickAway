// These IDs are saved in the existing equipped cosmetic columns. Keep them stable.
function reward(type, dbId, achievementId, art, name, accent) {
  const reactive = achievementId.startsWith("master-")
  return {
    id: (type === "button_skin" ? "skin_" : "profile_") + art,
    type, dbId, achievementId, name, accent, reactive,
    imageSrc: "/skins/rewards/" + art + ".webp",
    effectClass: reactive ? "skin-mastery" : "",
    gameImageScale: 100,
    shopImageScale: 100,
    description: reactive ? "Changes color at 5 and 10 hits in a row." : "Earned through Achievements.",
  }
}

const skin = (...args) => reward("button_skin", ...args)
const icon = (...args) => reward("profile_image", ...args)

export const ACHIEVEMENT_REWARDS = [
  icon(101, "easy-rounds-1", "cat", "Pip", "#00efea"),
  icon(103, "hard-rounds-50", "bot", "Pit Crew", "#ffb33f"),
  icon(105, "career-rounds-250", "wolf", "Road Wolf", "#e1efff"),
  icon(106, "easy-level-5", "sprout", "Sprout", "#acff41"),
  icon(108, "career-level-50", "bunny", "Vega", "#ff87f4"),
  icon(110, "career-level-250", "alien", "Nebula", "#a68bff"),
  icon(111, "easy-ranked-1", "helm", "Squire", "#c5e6ff"),
  icon(113, "hard-ranked-50", "oni", "Ronin", "#ff5546"),
  icon(115, "career-ranked-250", "knight", "Black Knight", "#7789ba"),
  icon(116, "easy-coins-500", "bug", "Loot Bug", "#ffe568"),
  icon(118, "hard-coins-5000", "lucky", "Lucky Cat", "#fffab4"),
  icon(120, "career-coins-50000", "king", "Kingpin", "#ffd35e"),
  icon(121, "easy-streak-20", "fox", "Spark", "#ffa430"),
  icon(123, "hard-streak-40", "volt", "Live Wire", "#fff761"),
  icon(125, "career-streak-50", "devil", "Redline", "#ff4162"),
  icon(126, "skill-clean-1", "penguin", "Snowcap", "#80eeff"),
  icon(128, "skill-clean-25", "owl", "Whiteout", "#ffffff"),
  icon(129, "skill-accuracy-90", "visor", "Switch", "#87ff77"),
  icon(131, "skill-ranked-streak-15", "bat", "Scout", "#c391ff"),
  icon(133, "skill-consec-wins-3", "raccoon", "Bandit", "#bbbbff"),
  icon(134, "skill-consec-wins-5", "bull", "Rampage", "#ff7441"),
  icon(135, "skill-score-100", "arcade", "Byte", "#45ffda"),
  // Only the six category masters and Master of Masters award skins.
  // Retired IDs remain reserved so old equipped values never select another item.
  skin(137, "master-rounds", "flag", "Victory Lap", "#ff4258"),
  skin(138, "master-level", "space", "Event Horizon", "#ad88ff"),
  skin(139, "master-ranked", "crown", "Sovereign", "#ffda4a"),
  skin(140, "master-economy", "gem", "Jackpot", "#47ffc8"),
  skin(141, "master-streak", "inferno", "Wildfire", "#ff8638"),
  skin(142, "master-skill", "crystal", "Shatterproof", "#8fffff"),
  skin(143, "master-of-masters", "prism", "Prism Shift", "#ff45d0"),
]

export const REWARD_BY_ACHIEVEMENT = Object.fromEntries(
  ACHIEVEMENT_REWARDS.map(item => [item.achievementId, item])
)
