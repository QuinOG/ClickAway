// Use the game's own artwork and fonts. FFmpeg combines real-time captures
// with title plates and a short original sound for each input.
import { chromium } from "@playwright/test"
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { resolve } from "node:path"

const out = resolve("docs/launch.local")
const raw = out + "/raw"
await mkdir(out, { recursive: true })
const asset = async (file, mime) => "data:" + mime + ";base64," + (await readFile(file)).toString("base64")
const brand = await asset("public/brand/bit-shift.svg", "image/svg+xml")
const russo = await asset("node_modules/@fontsource/russo-one/files/russo-one-latin-400-normal.woff2", "font/woff2")
const marker = await asset("public/fonts/shop/marker.woff2", "font/woff2")
const bold = await asset("public/fonts/shop/bold.woff2", "font/woff2")
const css = `
  @font-face{font-family:Russo;src:url(${russo})}
  @font-face{font-family:Marker;src:url(${marker})}
  @font-face{font-family:Bold;src:url(${bold})}
  *{box-sizing:border-box}
  body{margin:0;overflow:hidden;background:#160a2a;color:#fff8de;text-align:center;
    font:48px/1 Bold;height:100vh;
    background-image:radial-gradient(#ee72ff22 2px,transparent 2px),radial-gradient(ellipse at center,#5a2378 0%,#230e41 72%,#160922 100%);
    background-size:17px 17px,100% 100%}
  header{font:42px/1 Russo;display:flex;align-items:center;justify-content:center;gap:10px}
  header img{width:55px}
  i{color:#ccff16;font-style:normal}
  strong{font:100px/1 Bold;display:block;letter-spacing:.01em;text-transform:uppercase;text-shadow:0 6px #12051f}
  .tag{display:inline-block;background:#ccff16;box-shadow:0 8px #6f9000;color:#180720;
    font:63px/1 Bold;transform:rotate(-2deg);padding:14px 42px 11px;border-radius:14px}
  .fine{font:32px/1 Russo;letter-spacing:1px;color:#cdbadd}
  .stripe{position:absolute;left:-12%;width:124%;height:36px;top:52%;background:#ed2584;transform:rotate(-10deg);box-shadow:0 50px #80276f,0 90px #6e1e78}
  .cyan{color:#69efff}
`
const logo = '<header><img src="' + brand + '"><span>CLICK<i>AWAY</i></span></header>'
const browser = await chromium.launch()
async function plate(file, width, height, html) {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent("<!doctype html><style>" + css + "</style>" + html)
  await page.evaluate(async () => { await document.fonts.ready })
  if (await page.evaluate(() => Array.from(document.querySelectorAll("strong,header,.tag")).some(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth))) {
    throw new Error("Plate text does not fit " + file)
  }
  await page.screenshot({ path: file })
  await page.close()
}

const placements = [
  { name: "15-in-a-row", input: "touch", top: "CAN YOU HIT <i>15</i> IN A ROW?", line: "BEAT IT ON YOUR PHONE", y: 350, w: 756, h: 1092 },
  { name: "mouse-or-touch", input: "mouse", top: "ONE MISS.<br><i>STREAK OVER.</i>", line: "MOUSE OR TOUCH?", y: 648, w: 1040, h: 546 },
  { name: "shrinking-target", input: "touch", top: "EVERY HIT <i>SHRINKS</i> IT.", line: "WHAT'S YOUR BEST STREAK?", y: 350, w: 756, h: 1092, offset: 3.1 },
]
try {
  for (const {name, input, top, line, y, w, h} of placements) {
    const mouse = input === "mouse"
    await plate(raw + "/" + name + ".png", 1080, 1920, `
      <div class="stripe"></div>
      <div style="position:absolute;width:100%;top:${mouse ? 205 : 105}px">${logo}</div>
      <strong style="position:absolute;width:100%;top:${mouse ? 324 : 201}px;font-size:${mouse ? 142 : 94}px">${top}</strong>
      <div style="position:absolute;top:${y}px;left:${(1080-w)/2}px;width:${w}px;height:${h}px;box-shadow:0 0 0 5px #fff8de,0 0 0 15px #321357,0 10px 70px #120419"></div>
      <div style="position:absolute;top:${mouse ? 1290 : 1484}px;width:100%">
      <div class="tag">${line}</div>
      <div class="cyan" style="margin:26px 0 22px;font-size:43px">FREE IN YOUR BROWSER &nbsp; / &nbsp; LINK IN PROFILE</div>
      <div class="fine">SCRIPTED GAMEPLAY DEMO</div></div>
    `)
  }
  const arena = await asset(raw + "/mouse6.png", "image/png")
  await plate(out + "/guest.png", 1200, 630, `
    <div class="stripe"></div>
    <div style="position:absolute;left:15px;width:510px;top:84px">
      ${logo}
      <strong style="margin:54px 0 42px;font-size:84px">TWO TRIES.<br><i>BEAT MY SCORE</i></strong>
      <div class="tag" style="font-size:42px">PLAY FREE &nbsp; / &nbsp; 30 SEC</div>
    </div>
    <div style="position:absolute;left:552px;top:51px;width:588px;height:524px;transform:rotate(3deg);
      box-shadow:0 0 0 6px #fff8de,0 16px 0 6px #2a093c,0 20px 45px #140316;overflow:hidden;border-radius:30px">
      <img src="${arena}" style="height:100%;position:absolute;left:50%;transform:translateX(-50%)">
    </div>`)
} finally { await browser.close() }

if (process.argv.includes("--preview-only")) process.exit(0)

// A quiet pulse and a higher note at each streak milestone. No third-party music.
function sound(seconds, hits) {
  const rate = 48000
  const audio = new Float32Array(Math.ceil(rate * seconds))
  function note(start, frequency, duration, level, slide) {
    const offset = Math.round(start * rate)
    for (let i = 0; i < duration * rate && i + offset < audio.length; i++) {
      if (i + offset < 0) continue
      const t = i / rate
      audio[i + offset] += level * Math.sin(2 * Math.PI * (frequency * t + slide * t * t)) *
        Math.min(t * 400, 1) * Math.pow(1 - t / duration, 3)
    }
  }
  for (let t = 0; t < seconds - 0.25; t += 0.5) note(t, 112, 0.23, 0.19, -165)
  hits.forEach((t, index) => {
    if (t < 0) return
    note(t, [440, 554.37, 659.25, 880, 1108.73][index % 5], 0.18, 0.25, 430)
    if (index % 5 === 4) note(t + 0.065, 1318.51, 0.29, 0.14, 90)
  })
  return Buffer.from(audio.buffer)
}
for (const {name, input, y, w, h, offset = 0} of placements) {
  const marks = JSON.parse(await readFile(raw + "/" + input + ".json"))
  const start = marks.start - 0.17 + offset
  const seconds = marks.end - start
  await writeFile(raw + "/" + name + ".pcm", sound(seconds, marks.hits.map(t => t - start + 0.045)))
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-loop", "1", "-i", raw + "/" + name + ".png",
    "-ss", String(start), "-i", raw + "/" + input + ".webm", "-f", "f32le", "-ar", "48000", "-ac", "1", "-i", raw + "/" + name + ".pcm",
    "-filter_complex", "[1:v]" + (input === "touch" ? "crop=450:650:0:0," : "") + "scale=" + w + ":" + h + ":flags=lanczos[v];[0:v][v]overlay=(W-w)/2:" + y + ":shortest=1[clip]",
    "-map", "[clip]", "-map", "2:a", "-t", String(seconds), "-r", "30", "-c:v", "libx264", "-crf", "17",
    "-threads", "4", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out + "/" + name + ".mp4"])
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-ss", "2.2", "-i", out + "/" + name + ".mp4",
    "-frames:v", "1", "-q:v", "2", out + "/" + name + ".jpg"])
  console.log("Rendered", name)
}
