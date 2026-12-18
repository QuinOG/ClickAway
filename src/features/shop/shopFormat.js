export function formatCoins(value) {
  return Number.isFinite(value) ? value.toLocaleString("en-US") : "0"
}
