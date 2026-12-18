import "./hotStreakProgression.css"
import { Play } from "@phosphor-icons/react"
import { CrestIcon } from "../../../../components/art/GameIcons.jsx"
import {
  cancelCelebrationEffects,
  fireConfetti,
} from "../../../../services/celebrationEffects.js"
import { motion } from "motion/react"
import { useEffect, useMemo, useRef } from "react"
import { getRankImageSrc } from "../../../../utils/rankUtils.js"
import { useFeedbackPreferences } from "../../../../app/useFeedbackPreferences.js"
import { FEEDBACK_EVENTS } from "../../../../constants/feedbackEvents.js"
import { DIFFICULTY_IDS } from "../../../../constants/gameModesConfig.js"
import { usePrefersReducedMotion } from "./gameRoundOverlayMotionHooks.js"
import { HotStreakBackdrop, HotStreakModeTag } from "./hotStreakSceneParts.jsx"

const MotionSection = motion.section

// The scene choreographs its own layers in CSS; the frame only fades.
function getFrameVariants(prefersReducedMotion) {
  if (prefersReducedMotion) {
    return { hidden: { opacity: 1 }, visible: { opacity: 1 }, exit: { opacity: 1 } }
  }

  return {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } },
    exit: { opacity: 0, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } },
  }
}

function getCrestToneFromLabel(label = "") {
  const tier = String(label).split(" ")[0].toLowerCase()
  return ["gold", "silver", "bronze", "platinum", "diamond", "deadeye"].includes(tier) ? tier : "unranked"
}

function formatNumber(value = 0) {
  return Number(value).toLocaleString()
}

// Progress inside the new division, when the flow passes it. Labels alone
// (older callers) still render the title, rank and summary.
function getDivisionTrack(projectedRankProgress, projectedRankLabel) {
  if (!projectedRankProgress || projectedRankProgress.tierLabel !== projectedRankLabel) return null
  const { mmr, rr, rrMax, isTopRank, nextTierLabel, mmrToNextTier } = projectedRankProgress
  if (!Number.isFinite(Number(mmr))) return null
  if (isTopRank) {
    return { fromText: `${projectedRankLabel}`, toText: "Top rank", value: formatNumber(mmr), percent: 100, toNext: null, nextTierLabel: null }
  }
  if (!Number.isFinite(Number(rr)) || !Number(rrMax)) return null
  const toNext = Math.max(0, Number(mmrToNextTier) || 0)
  return {
    fromText: projectedRankLabel,
    value: formatNumber(mmr),
    toText: nextTierLabel,
    toValue: formatNumber(Number(mmr) + toNext),
    percent: Math.max(0, Math.min(100, (Number(rr) / Number(rrMax)) * 100)),
    toNext,
    nextTierLabel,
  }
}

export default function PromotionModal({
  isPlacementReveal,
  currentRankLabel,
  projectedRankLabel,
  roundRankDelta = null,
  projectedRankProgress = null,
  buttonLabel = "Continue",
  onContinue,
  secondaryLabel = null,
  onSecondary = null,
}) {
  const { effectivePreferences, emitFeedback } = useFeedbackPreferences()
  const prefersReducedMotion = usePrefersReducedMotion()
  const buttonRef = useRef(null)

  const frameVariants = useMemo(() => getFrameVariants(prefersReducedMotion), [prefersReducedMotion])
  const track = getDivisionTrack(projectedRankProgress, projectedRankLabel)
  const rankImageSrc = getRankImageSrc(projectedRankLabel)
  const showsDelta = !isPlacementReveal && Number.isFinite(Number(roundRankDelta)) && Number(roundRankDelta) > 0

  useEffect(() => {
    emitFeedback(FEEDBACK_EVENTS.RANK_CHANGE, {
      eventId: `rank-${currentRankLabel}-${projectedRankLabel}-${isPlacementReveal}`,
      scope: "round-result",
    })
  }, [currentRankLabel, emitFeedback, isPlacementReveal, projectedRankLabel])

  // Delay focus until after badge reveal — don't interrupt the moment.
  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => buttonRef.current?.focus(),
      prefersReducedMotion ? 0 : 900
    )
    return () => window.clearTimeout(timeoutId)
  }, [prefersReducedMotion])

  // Confetti burst timed to land when the new rank badge springs in.
  useEffect(() => {
    if (prefersReducedMotion || !effectivePreferences.flashes) return undefined

    const fire = (angle, origin) =>
      fireConfetti({
        particleCount: 48,
        angle,
        spread: 62,
        startVelocity: 44,
        decay: 0.9,
        origin,
        colors: ["#ffa81d", "#d5ff23", "#fff5af", "#ff538a", "#ffce47", "#ffffff"],
        zIndex: 9999,
      })

    const timeoutId = window.setTimeout(() => {
      fire(70, { x: 0.22, y: 0.46 })
      fire(110, { x: 0.78, y: 0.46 })
    }, 640)

    return () => {
      window.clearTimeout(timeoutId)
      cancelCelebrationEffects()
    }
  }, [effectivePreferences.flashes, prefersReducedMotion])

  const summary = isPlacementReveal
    ? [`Your first visible rank is ${projectedRankLabel}`]
    : [`Promoted from ${currentRankLabel}`]
  if (track?.toNext != null && track.nextTierLabel) {
    summary.push(`${formatNumber(track.toNext)} RR to ${track.nextTierLabel}`)
  }

  return (
    <MotionSection
      className={`hsSceneFrame${prefersReducedMotion ? " isReducedMotion" : ""}`}
      data-tier={getCrestToneFromLabel(projectedRankLabel)}
      aria-labelledby="promotion-modal-title"
      aria-live="polite"
      variants={frameVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
    >
      <div className="hsScene isRank">
        <HotStreakBackdrop
          posterSrc="/art/shop/button-poster.webp"
          showFlash={effectivePreferences.flashes !== false}
          portrait={rankImageSrc
            ? <img src={rankImageSrc} alt="" width="220" height="220" decoding="async" />
            : <CrestIcon tone={getCrestToneFromLabel(projectedRankLabel)} size={220} />}
        />

        <div className="hsPanel">
          <HotStreakModeTag modeId={DIFFICULTY_IDS.HARD} />

          <h2 id="promotion-modal-title" className="hsTitle">
            {isPlacementReveal ? "Rank revealed!" : "Rank up!"}
          </h2>

          <div className="hsScore">
            <p className="hsHero">{projectedRankLabel}</p>
            {showsDelta ? <b>+{formatNumber(roundRankDelta)} RR</b> : null}
          </div>

          {track ? (
            <div className="hsTrack" aria-hidden="true">
              <div className="hsTrackLine">
                <span><span>{track.fromText}</span><span>{track.value}</span></span>
                <strong>
                  <span>{track.toText}</span>
                  {track.toValue ? <span>{track.toValue}</span> : null}
                </strong>
              </div>
              <div className="hsBar"><i style={{ "--hs-pct": `${track.percent}%` }} /></div>
            </div>
          ) : null}

          <p className="hsSummary">
            {summary.map((part) => <span key={part}>{part}</span>)}
          </p>

          <div className="hsActions">
            {secondaryLabel && onSecondary ? (
              <button type="button" className="hsButton isSecondary" onClick={onSecondary}>
                {secondaryLabel}
              </button>
            ) : null}
            <button
              ref={buttonRef}
              type="button"
              className="hsButton isPrimary"
              onClick={onContinue}
            >
              {/^play/i.test(buttonLabel) ? <Play weight="fill" aria-hidden="true" /> : null}
              {buttonLabel}
            </button>
          </div>
        </div>
      </div>
    </MotionSection>
  )
}
