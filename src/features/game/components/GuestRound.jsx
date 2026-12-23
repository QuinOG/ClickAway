import { formatRoundTime } from "../../../utils/roundTime.js"
import { countStep } from "../../../services/launchMetrics.js"
import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import ClickAwayBrand from "../../../components/ClickAwayBrand.jsx"
import { getDifficultyById } from "../../../constants/gameModesConfig.js"
import { dailyChallenge, rematch, scoreLink } from "../scoreChallenge.js"
import { downloadScoreCard } from "../scoreCard.js"
import "./guestRound.css"

function ChallengeSwitch({ day }) {
  return day
    ? <Link to="/guest?score=645">Try the 645 challenge</Link>
    : <Link to="/guest?daily=1">Daily challenge · Beat {dailyChallenge().target}</Link>
}

function useDailyRollover(day) {
  const [today, setToday] = useState(() => dailyChallenge().day)
  useEffect(() => {
    if (!day || day !== today) return
    const timer = setTimeout(() => setToday(dailyChallenge().day), Math.max(0, Date.parse(day) + 86400000 - Date.now() + 100))
    return () => clearTimeout(timer)
  }, [day, today])
  return Boolean(day && today !== day)
}

export function GuestIntro({ onStart, recentRounds, playerBestScore, skin, challenge, signedIn }) {
  useEffect(() => { countStep("visit") }, [])
  const { streak: goal, target, day } = challenge
  const expired = useDailyRollover(day)
  const returning = recentRounds.length > 0
  const start = () => onStart("normal")
  return (
    <section className="guestRound" aria-labelledby="guest-title">
      <div className="guestContent">
        <span className="guestBrand"><ClickAwayBrand /></span>
        <p className="guestKicker">{day ? "Daily · " + day + " UTC" : goal ? "Streak challenge" : "Two tries"} · {getDifficultyById("normal").durationSeconds} seconds</p>
        <h1 id="guest-title">{goal ? "Hit " + goal + " in a row" : <>Beat <em>{target}</em></>}</h1>
        <p>{goal ? "Every hit moves the target. A miss resets your streak." :
          <>The target moves and shrinks with each hit. <strong>Bullseyes score double.</strong></>}</p>
        {day && <small>Same goal for everyone. New score at midnight UTC.</small>}
        {returning && <small>Personal best · {playerBestScore.toLocaleString()}</small>}
        {expired ? <a href="/guest?daily=1">Load today's challenge</a> :
        <button className="guestStart" type="button" onClick={start}>
          <span className="guestDisplay" aria-hidden="true">
            {skin.buttonSkinImageSrc
              ? <img src={skin.buttonSkinImageSrc} alt="" />
              : <span className={`bigCircleButton ${skin.buttonSkinClass || "skin-default"}`} />}
          </span>
          <span className="guestPrimary">{returning ? "Play again" : goal ? "Tap target to start" : "Play now"}</span>
        </button>}
        <ChallengeSwitch day={day} />
        <div className="guestLinks">
          {signedIn ? <Link to="/game">Back to lobby</Link> : <>
          <Link to="/support">Privacy</Link>
          <Link to="/login">Log in</Link>
          <Link to="/signup">{returning ? "Save guest progress" : "Create account"}</Link>
          </>}
        </div>
      </div>
    </section>
  )
}

export function GuestResults({
  challenge, signedIn, sessionStats,
  roundTiming, score, accuracy, avgReactionMs, hits, bestStreak, bestScore, onStartCasual,
  roundSaveStatus, roundSaveError, roundCoinsEarned, roundXpEarned,
}) {
  const { streak: goal, target, day } = challenge
  const expired = useDailyRollover(day)
  const reaction = hits && avgReactionMs != null ? Math.round(avgReactionMs) + " ms" : "—"
  const [cardError, setCardError] = useState(false)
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
    const text = "I scored " + score + " in ClickAway" + (day ? " on the " + day + " daily challenge" : "") + " with " + accuracy + " accuracy. Can you beat me in two tries?"
    const url = scoreLink(location.origin, score)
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
        <p className="guestKicker">{day ? "Daily · " + day : goal ? "Streak challenge" : sessionStats.rounds <= 2 ? "Try " + sessionStats.rounds + " of 2" : "Rematch"}{roundTiming ? " / " + formatRoundTime(roundTiming) : ""}</p>
        <h1 id="guest-result-title" ref={title} tabIndex={-1}>
          {saved && score > target ? "Challenge won!" : saved && score > bestScore ? (bestScore > 0 ? "New best!" : "First score") : "Round complete"}
        </h1>
        <strong className="guestScore">{score.toLocaleString()}</strong>
        {saved && !goal && <strong className="guestPrompt">{rematch(score, bestScore, target)}</strong>}
        {saved && !day && !goal && sessionStats.rounds === 2 && <small>Best of two · {sessionStats.bestScore} / Goal · {target + 1}</small>}
        {saved && goal && <strong>{bestStreak >= goal ? "Goal reached! " + goal + " in a row" : "Best streak " + bestStreak + " of " + goal}</strong>}
        <dl>
          <div><dt>Accuracy</dt><dd>{accuracy}</dd></div>
          <div><dt>Avg reaction</dt><dd>{reaction}</dd></div>
          <div><dt>Best streak</dt><dd>{bestStreak}</dd></div>
        </dl>
        <p role="status">{pending ? "Checking your round…"
          : saved ? <>+{roundCoinsEarned} coins · +{roundXpEarned} XP</>
            : roundSaveError || "We couldn't confirm this round."}</p>
        {expired && !pending ? <a href="/guest?daily=1">Play today's challenge</a> :
          <button className="guestPrimary" type="button" disabled={pending} onClick={onStartCasual}>{!day && !goal && sessionStats.rounds === 1 ? "Take second try" : "Play again"}</button>}
        {saved && <div className="guestLinks">
          <button type="button" className="guestShare" onClick={share} aria-live="polite">{shareStatus || "Challenge a friend"}</button>
          <button type="button" className="guestShare" onClick={() => {
            setCardError(false)
            downloadScoreCard({ score, accuracy, reaction, bestStreak, day }).catch(() => setCardError(true))
          }}>Save scorecard</button>
        </div>}
        {cardError && <small role="alert">Card unavailable. Use Challenge a friend to share a link.</small>}
        {!pending && <div className="guestLinks">
          <ChallengeSwitch day={day} />
          {signedIn ? <Link to="/game">Back to lobby</Link> :
            <Link className="guestSave" to="/signup">{saved ? "Create account to save progress" : "Create account"}</Link>}
        </div>}
        {!signedIn && <small>Guest progress lasts up to 7 days in this browser.</small>}
      </div>
    </section>
  )
}
