export const PILOT_SCORE = 645

export function dailyChallenge(now = new Date()) {
  const day = now.toISOString().slice(0, 10)
  const dayNumber = Date.parse(day) / 86400000
  return { day, target: 300 + ((dayNumber * 9) % 17) * 20 }
}

export function readChallenge(search, daily = dailyChallenge()) {
  const params = new URLSearchParams(search)
  const score = params.get("score")
  const goal = params.get("goal")
  if (/^(0|[1-9]\d{0,6})$/.test(score)) return { target: Number(score), kind: "score" }
  if (params.get("daily") === "1") return { ...daily, kind: "daily" }
  if (/^[1-9]\d{0,2}$/.test(goal)) return { streak: Number(goal), kind: "streak" }
  return { target: PILOT_SCORE, kind: "pilot" }
}

export function rematch(score, best, target) {
  const gap = target + 1 - score
  if (gap < 1) return "You beat " + target + "! Challenge a friend."
  if (gap <= 50) return gap + (gap === 1 ? " point" : " points") + " to beat " + target + "."
  const next = Math.min(Math.max(score, best) + 1, target + 1)
  return "Aim for " + next + " next. Bullseyes score double."
}

export function scoreLink(origin, score) {
  return origin + "/guest?utm_source=share&score=" + score
}
