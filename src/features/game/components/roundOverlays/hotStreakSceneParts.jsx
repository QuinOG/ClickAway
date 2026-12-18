import { DIFFICULTIES_BY_ID, DIFFICULTY_IDS } from "../../../../constants/gameModesConfig.js"

// Shared art for the "Hot streak" promotion and rewards scenes
// (docs/mockups/loop-round-3.html, variant 01). Everything here is decorative.

const SPARK_COLORS = ["#ffa81d", "#d5ff23", "#fff5af", "#ff538a"]
const SPARKS = Array.from({ length: 32 }, (_, index) => {
  const x = 8 + ((index * 67) % 110)
  const y = (index * 43) % 154
  return {
    fill: SPARK_COLORS[index % 4],
    transform: `translate(${index % 2 ? 400 - x : x} ${y}) rotate(${index * 37})`,
    d: index % 5 ? "M0 0h3v8H0z" : "M0 -10L2 -2L8 0L2 2L0 10L-2 2L-8 0L-2 -2Z",
  }
})

export function HotStreakBackdrop({ posterSrc, portrait, showFlash = true }) {
  return (
    <>
      <div className="hsStreak" aria-hidden="true" />
      <div className="hsPoster" aria-hidden="true" style={{ "--hs-art": `url("${posterSrc}")` }} />
      <div className="hsBlast" aria-hidden="true" />
      <svg className="hsSparks" viewBox="0 0 400 160" aria-hidden="true" focusable="false">
        {SPARKS.map((spark, index) => (
          <path key={index} fill={spark.fill} transform={spark.transform} d={spark.d} />
        ))}
      </svg>
      <div className="hsPortrait" aria-hidden="true">{portrait}</div>
      {showFlash ? <div className="hsFlash" aria-hidden="true" /> : null}
    </>
  )
}

export function HotStreakModeTag({ modeId = DIFFICULTY_IDS.HARD }) {
  const mode = DIFFICULTIES_BY_ID[modeId] ?? DIFFICULTIES_BY_ID[DIFFICULTY_IDS.HARD]
  const isRanked = modeId === DIFFICULTY_IDS.HARD
  return (
    <p className="hsTag">
      <img src={isRanked ? "/art/icons/ranked.png" : "/art/icons/coin.png"} alt="" width="34" height="34" />
      <span>{mode?.label ?? "Ranked"}</span>
      {mode?.durationSeconds ? <span aria-hidden="true">/</span> : null}
      {mode?.durationSeconds ? <span>{mode.durationSeconds} sec</span> : null}
    </p>
  )
}
