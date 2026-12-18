// Exact rule rows a mod can move. `higherIsBetter` colours the change.
export const MOD_STAT_ROWS = [
  { rule: "initialButtonSize", label: "Target size", higherIsBetter: true, format: (value) => `${Math.round(value)}px` },
  { rule: "minButtonSize", label: "Minimum size", higherIsBetter: true, format: (value) => `${Math.round(value)}px` },
  // A higher shrink factor means the target shrinks less per hit.
  { rule: "shrinkFactor", label: "Shrink per hit", higherIsBetter: true, format: (value) => `${Number(((1 - value) * 100).toFixed(1))}%` },
  { rule: "scoreMultiplier", label: "Score", higherIsBetter: true, format: (value) => `${Math.round(value * 100)}%` },
  { rule: "comboStep", label: "Combo step", higherIsBetter: false, format: (value) => `${value}-hit streak` },
  { rule: "missPenalty", label: "Miss cost", higherIsBetter: false, format: (value) => (value > 0 ? `${value} ${value === 1 ? "pt" : "pts"}` : "Free") },
  { rule: "powerupAwardMultiplier", label: "Charge pace", higherIsBetter: false, format: (value) => `x${value.toFixed(2)}` },
  { rule: "startingPowerupCharges", label: "Starting charges", higherIsBetter: true, format: (value) => String(value) },
]

// The rows a slot's mods can change, in table order.
export function getSlotStatRows(modules = []) {
  const ruleKeys = new Set(modules.flatMap((module) => Object.keys(module.effects ?? {})))
  return MOD_STAT_ROWS.filter((row) => ruleKeys.has(row.rule))
}

export function getStatChange(row, fromRules = {}, toRules = {}) {
  const from = Number(fromRules[row.rule]) || 0
  const to = Number(toRules[row.rule]) || 0
  if (Number(from.toFixed(4)) === Number(to.toFixed(4))) return "same"
  return (to > from) === row.higherIsBetter ? "gain" : "cost"
}
