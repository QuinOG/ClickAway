import { AnimatePresence, useIsPresent, motion } from "motion/react"
import { useEffect, useLayoutEffect, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"

import { ROUND_PHASE } from "../constants/gameConstants.js"
import { useFeedbackPreferences } from "../app/useFeedbackPreferences.js"
import { GuestIntro, GuestResults } from "../features/game/components/GuestRound.jsx"
import { readChallenge } from "../features/game/scoreChallenge.js"
import GameArena from "../features/game/components/GameArena.jsx"
import GameHud from "../features/game/components/GameHud.jsx"
import PowerupTray from "../features/game/components/PowerupTray.jsx"
import { CountdownOverlay, GameOverFlow, ReadyOverlay } from "../features/game/components/gameRoundOverlayExports.jsx"
import { useGameScreenController } from "../features/game/hooks/useGameScreenController.js"
import { fetchReplay } from "../services/clickAwayHttpApiClient.js"
import { isValidGhostReplay, normalizeReplayRecord } from "../utils/replayUtils.js"
import "../features/game/components/game-design-pass.css"

const MotionDiv = motion.div

// Stage enters slowly (backdrop fades in as the round ends), exits fast (round is starting).
const stageVariants = {
  hidden: { opacity: 0, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } },
  visible: { opacity: 1, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } },
}

// A leaving overlay fades over the arena, so it stops taking clicks at once.
// Otherwise an early click at the target could follow a lobby link.
function OverlayStage({ children }) {
  const isPresent = useIsPresent()
  return (
    <MotionDiv
      className="gameOverlay gameOverlayStage"
      variants={stageVariants}
      initial="hidden"
      animate="visible"
      exit="hidden"
      inert={!isPresent}
    >
      {children}
    </MotionDiv>
  )
}

export default function GamePage({ onPhaseChange, ...props }) {
  const {
    effectivePreferences,
    emitFeedback,
    stopFeedback,
  } = useFeedbackPreferences()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isGuest = Boolean(props.onGuestStart)
  const challengeMode = isGuest || props.scoreChallenge
  const [challenge] = useState(() => readChallenge(searchParams))
  const challengeId = challengeMode ? null : Number(searchParams.get("challengeId")) || null
  const replayId = challengeMode ? null : Number(searchParams.get("replayId")) || null
  const recordingDuel = !challengeId && !replayId && searchParams.get("recordDuel") === "1"
  const [ghostLoadAttempt, setGhostLoadAttempt] = useState(0)
  const [loadState, setLoadState] = useState({
    replayId: null,
    replay: null,
    error: "",
  })

  useEffect(() => {
    if (!replayId) {
      return undefined
    }

    let isCancelled = false

    async function loadGhostReplay() {
      setLoadState({ replayId, replay: null, error: "" })

      try {
        const response = await fetchReplay(replayId)
        if (isCancelled) return
        if (!isValidGhostReplay(response?.replay)) throw new Error("Unable to load a valid ghost replay. Please retry.")
        setLoadState({
          replayId,
          replay: normalizeReplayRecord(response.replay),
          error: "",
        })
      } catch (error) {
        if (isCancelled) return
        setLoadState({
          replayId,
          replay: null,
          error: error.message || "Unable to load ghost replay.",
        })
      }
    }

    loadGhostReplay()

    return () => {
      isCancelled = true
    }
  }, [replayId, ghostLoadAttempt])

  const ghostReplay = loadState.replayId === replayId ? loadState.replay : null
  const ghostLoadError = loadState.replayId === replayId ? loadState.error : ""

  const game = useGameScreenController({
    ...props,
    ghostReplay,
    challengeId,
    autoStartGhostDuel: Boolean(replayId && challengeId && isValidGhostReplay(ghostReplay)),
    onExitDuel: () => setSearchParams({}, { replace: true }),
    emitFeedback,
    allowScreenShake: effectivePreferences.screenShake,
  })

  useLayoutEffect(() => {
    onPhaseChange?.(game.phase)
  }, [game.phase, onPhaseChange])

  useEffect(() => () => {
    onPhaseChange?.(ROUND_PHASE.READY)
  }, [onPhaseChange])

  useEffect(() => () => {
    stopFeedback()
  }, [stopFeedback])

  const duelError = (challengeId && !replayId ? "This duel link is missing its rival run." : "")
    || ghostLoadError || game.duelStartError
  const isLoadingGhostReplay = Boolean(challengeId && replayId && !ghostReplay && !duelError)
  let activeOverlay = null
  const entranceOverlay = !duelError && game.entranceOverlayProps
    ? <CountdownOverlay isGuest={isGuest} key="round-entrance" {...game.entranceOverlayProps} />
    : null

  if (game.phase === ROUND_PHASE.READY && !entranceOverlay && !duelError && !isLoadingGhostReplay) {
    activeOverlay = challengeMode ? (
      <GuestIntro key="guest-intro" {...game.readyOverlayProps} skin={game.arenaProps} challenge={challenge} signedIn={!isGuest} />
    ) : (
      <ReadyOverlay
        key="ready-overlay"
        {...game.readyOverlayProps}
        recordingDuel={recordingDuel}
        targetPreview={{
          skinClass: game.arenaProps.buttonSkinClass,
          imageSrc: game.arenaProps.buttonSkinImageSrc,
          imageScale: game.arenaProps.buttonSkinImageScale,
          arenaThemeClass: game.arenaProps.arenaThemeClass,
        }}
      />
    )
  } else if (game.phase === ROUND_PHASE.GAME_OVER) {
    activeOverlay = challengeMode
      ? <GuestResults key="guest-results" {...game.gameOverOverlayProps} challenge={challenge} signedIn={!isGuest} />
      : <GameOverFlow onBackToDuels={() => navigate("/challenges")} key="game-over-flow" {...game.gameOverOverlayProps} recordingDuel={recordingDuel} />
  }

  return (
    <div className={game.gameScreenClassName}>
      {duelError ? (
        <div className="ghostDuelError" role="alert">
          {duelError}
          {replayId ? <button type="button" onClick={() => {
            if (game.duelStartError) game.entranceOverlayProps?.onRetry?.()
            else setGhostLoadAttempt((attempt) => attempt + 1)
          }}>{game.duelStartError ? "Retry duel" : "Retry ghost"}</button> : null}
          <button type="button" onClick={() => {
            game.entranceOverlayProps?.onCancel?.()
            setSearchParams({}, { replace: true })
          }}>Leave duel</button>
        </div>
      ) : isLoadingGhostReplay ? (
        <div className="ghostDuelError" role="status">Loading your rival's run…</div>
      ) : null}

      <GameHud {...game.hudProps} />

      <GameArena {...game.arenaProps} roundOverlay={entranceOverlay} />

      <PowerupTray {...game.powerupTrayProps} variant="arcade" />

      <AnimatePresence initial={false}>
        {activeOverlay ? (
          <OverlayStage key="overlay-stage">
            <AnimatePresence mode="wait">
              {activeOverlay}
            </AnimatePresence>
          </OverlayStage>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
