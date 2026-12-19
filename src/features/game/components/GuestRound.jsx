import { formatRoundTime } from "../../../utils/roundTime.js"
import { countStep } from "../../../services/launchMetrics.js"
import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import ClickAwayBrand from "../../../components/ClickAwayBrand.jsx"
import { getDifficultyById } from "../../../constants/gameModesConfig.js"
import "./guestRound.css"

function streakGoal() {
  const goal = new URLSearchParams(window.location.search).get("goal")
  return /^[1-9]\d{0,2}$/.test(goal) ? Number(goal) : null
}

export function GuestIntro({ onStart, recentRounds, playerBestScore, skin }) {
  useEffect(() => { countStep("visit") }, [])
  const goal = streakGoal()
  const returning = recentRounds.length > 0
  const start = () => onStart("normal")
  return (
    <section className="guestRound" aria-labelledby="guest-title">
      <div className="guestContent">
        <span className="guestBrand"><ClickAwayBrand /></span>
        <p className="guestKicker">Guest play · {getDifficultyById("normal").durationSeconds} seconds</p>
        <h1 id="guest-title">{goal ? "Hit " + goal + " in a row" : returning ? "Beat your best" : "Hit the target"}</h1>
        <p>{goal ? "Every hit moves the target. A miss resets your streak." : returning
          ? <>Best score <strong>{playerBestScore.toLocaleString()}</strong> · {recentRounds[0].score.toLocaleString()} last round</>
          : "Every hit moves the target. Keep hitting it to build a streak."}</p>
        <button className="guestStart" type="button" onClick={start}>
          <span className="guestDisplay" aria-hidden="true">
            {skin.buttonSkinImageSrc
              ? <img src={skin.buttonSkinImageSrc} alt="" />
              : <span className={`bigCircleButton ${skin.buttonSkinClass || "skin-default"}`} />}
          </span>
          <span className="guestPrimary">{returning ? "Play again" : "Tap target to start"}</span>
        </button>
        <div className="guestLinks">
          <Link to="/support">Privacy</Link>
          <Link to="/login">Log in</Link>
          <Link to="/signup">{returning ? "Save guest progress" : "Create account"}</Link>
        </div>
      </div>
    </section>
  )
}

export function GuestResults({
  roundTiming, score, accuracy, avgReactionMs, hits, bestStreak, bestScore, onStartCasual,
  roundSaveStatus, roundSaveError, roundCoinsEarned, roundXpEarned,
}) {
  const goal = streakGoal()
  const [shareStatus, setShareStatus] = useState("")
  const title = useRef(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [])
  const saved = roundSaveStatus === "saved"
  const pending = ["idle", "saving", "checking"].includes(roundSaveStatus)
  useEffect(() => {
    if (saved) {
      countStep("finish")
      if (goal === 15) countStep(bestStreak >= goal ? "goal_met" : "goal_missed")
    } else if (["failed", "unconfirmed"].includes(roundSaveStatus)) countStep("save_error")
  }, [saved, roundSaveStatus, bestStreak, goal])

  async function share() {
    const text = "I scored " + score + " in ClickAway with a streak of " + bestStreak + " and " + accuracy + " accuracy. Can you beat my streak?"
    const url = location.origin + "/guest?utm_source=share" + (bestStreak < 999 ? "&goal=" + (bestStreak + 1) : "")
    try {
      if (navigator.share) await navigator.share({ text, url })
      else await navigator.clipboard.writeText(text + " " + url)
      countStep("share")
      setShareStatus(navigator.share ? "Share complete" : "Copied!")
    } catch (error) {
      if (error.name !== "AbortError") setShareStatus(text + " " + url)
    }
  }

  return (
    <section className="guestRound" aria-labelledby="guest-result-title">
      <div className="guestContent guestResults">
        <p className="guestKicker">Guest play · Casual{roundTiming ? " / " + formatRoundTime(roundTiming) : ""}</p>
        <h1 id="guest-result-title" ref={title} tabIndex={-1}>
          {saved && score > bestScore ? (bestScore > 0 ? "New best!" : "First score") : "Round complete"}
        </h1>
        <strong className="guestScore">{score.toLocaleString()}</strong>
        <span className="guestKicker">{saved && score <= bestScore && bestScore > 0 ? (bestScore - score + 1) + " more to beat your best" : "Score"}</span>
        {saved && goal && <strong>{bestStreak >= goal ? "Goal reached! " + goal + " in a row" : "Best streak " + bestStreak + " of " + goal}</strong>}
        <dl>
          <div><dt>Accuracy</dt><dd>{accuracy}</dd></div>
          <div><dt>Avg reaction</dt><dd>{hits && avgReactionMs != null ? Math.round(avgReactionMs) + " ms" : "—"}</dd></div>
          <div><dt>Best streak</dt><dd>{bestStreak}</dd></div>
        </dl>
        <p role="status">{pending ? "Checking your round…"
          : saved ? <>+{roundCoinsEarned} coins · +{roundXpEarned} XP</>
            : roundSaveError || "We couldn't confirm this round."}</p>
        <button className="guestPrimary" type="button" disabled={pending} onClick={onStartCasual}>Play again</button>
        {!pending && <Link className="guestSave" to="/signup">{saved ? "Create account to save progress" : "Create account"}</Link>}
        {saved && <button type="button" className="guestShare" onClick={share} aria-live="polite">{shareStatus || "Share my streak"}</button>}
        <small>{saved && "Keep your scores, coins and XP when you sign up. "}Guest progress lasts up to 7 days in this browser.</small>
      </div>
    </section>
  )
}
