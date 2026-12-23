// Paint locally so the card contains no player ID, account name or private URL.
export async function downloadScoreCard({ score, accuracy, reaction, bestStreak, day }) {
  const canvas = document.createElement("canvas")
  canvas.width = 1200
  canvas.height = 630
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Canvas unavailable")
  await document.fonts?.load('48px "Russo One"')
  const lime = "#caff18", white = "#fffbed", ink = "#130b26"
  const fill = (color, x, y, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const text = (message, x, y, size, color, width = 1100) => {
    ctx.fillStyle = color
    ctx.font = size + 'px "Russo One", sans-serif'
    ctx.textAlign = "center"
    ctx.fillText(message, x, y, width)
  }
  const gradient = ctx.createRadialGradient(600, 240, 40, 600, 240, 660)
  gradient.addColorStop(0, "#6826c0")
  gradient.addColorStop(1, ink)
  fill(gradient, 0, 0, 1200, 630)
  ctx.save()
  ctx.translate(600, 220)
  for (let i = 0; i < 32; i++) {
    ctx.rotate(Math.PI / 16)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(800, 0)
    ctx.lineTo(800, 75)
    ctx.fillStyle = "#10002833"
    ctx.fill()
  }
  ctx.restore()
  text(day ? "CLICKAWAY   /   DAILY   /   " + day : "CLICKAWAY   /   TWO TRIES", 600, 75, 38, white)
  text("CAN YOU BEAT", 600, 160, 58, white)
  text(score + "?", 600, 350, 218, lime)
  fill(ink, 0, 390, 1200, 155)
  for (const [i, [name, value]] of [["ACCURACY", accuracy], ["AVG REACTION", reaction], ["BEST STREAK", bestStreak]].entries()) {
    text(name, 200 + 400 * i, 441, 24, "#6deaff")
    text(value, 200 + 400 * i, 507, 50, white, 360)
  }
  fill(lime, 0, 545, 1200, 85)
  text(location.host + "/guest?score=" + score, 600, 602, 38, ink)
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"))
  if (!blob) throw new Error("Card unavailable")
  const link = document.createElement("a")
  link.download = "ClickAway-" + score + ".png"
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
