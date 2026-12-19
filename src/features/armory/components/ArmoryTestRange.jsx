import { createRandomSeed } from "../../../game/engine/seededRng.js"
import { useEffect, useState } from "react"

import { PartEmblem } from "../../../components/art/GameIcons.jsx"
import { getPassiveModuleById } from "../../../constants/buildcraft.js"
import { FEEDBACK_EVENTS } from "../../../constants/feedbackEvents.js"
import GameArena from "../../game/components/GameArena.jsx"
import PowerupTray from "../../game/components/PowerupTray.jsx"
import { useOverlayDismiss } from "../useOverlayDismiss.js"
import { RANGE_DURATION_SECONDS, RANGE_PHASE, useArmoryRangeRound } from "../hooks/useArmoryRangeRound.js"

function RangeReadout({ range }) {
  const progress = Math.max(0, Math.min(1, range.timeLeft / RANGE_DURATION_SECONDS))
  return (
    <div className="armoryRangeReadout" aria-hidden="true">
      <div className="armoryRangeReadoutStat isScore">
        <span className="armoryRangeReadoutLabel">Score</span>
        <strong className="armoryRangeReadoutValue">{range.score}</strong>
      </div>
      <div
        className={`armoryRangeReadoutStat isTime ${range.timeLeft <= 3 ? "isLow" : ""}`}
        style={{ "--range-time": `${progress * 360}deg` }}
      >
        <strong className="armoryRangeReadoutValue">{range.timeLeft}</strong>
        <span className="armoryRangeReadoutLabel">sec</span>
      </div>
      <div className="armoryRangeReadoutStat isStreak">
        <span className="armoryRangeReadoutLabel">Streak</span>
        <strong className="armoryRangeReadoutValue">
          {range.streak}
          {range.comboMultiplier > 1 ? <span className="armoryRangeCombo">x{range.comboMultiplier}</span> : null}
        </strong>
      </div>
      <span className="armoryRangeReadoutTag">Test sample · no rewards</span>
    </div>
  )
}

// Last range sample per build+rules, kept for the session so a second run
// always has a baseline to compare against.
const rangeHistory = new Map()
let rangeMountCounter = 0

function getAccuracyValue(results) {
  const total = results.hits + results.misses
  return total > 0 ? Math.round((results.hits / total) * 100) : 0
}

const RESULT_ROWS = [
  { key: "score", label: "Score", read: (r) => r.score ?? 0, format: (v) => v },
  { key: "hits", label: "Hits", read: (r) => r.hits, format: (v) => v },
  { key: "bullseyes", label: "Perfect hits", bonus: true, read: (r) => r.bullseyes ?? 0, format: (v) => v },
  { key: "time", label: "Duration", read: (r) => r.durationSeconds ?? RANGE_DURATION_SECONDS, format: (v) => Number(v.toFixed(2)) + "s" },
  { key: "pace", label: "Hits/sec", read: (r) => r.hits / (r.durationSeconds ?? RANGE_DURATION_SECONDS), format: (v) => v.toFixed(2) },
  { key: "goldPoints", label: "Gold bonus", bonus: true, read: (r) => r.goldPoints ?? 0, format: (v) => v },
  { key: "goldHits", label: "Gold hits", bonus: true, read: (r) => r.goldHits ?? 0, format: (v) => v },
  { key: "bestStreak", label: "Best streak", read: (r) => r.bestStreak, format: (v) => v },
  { key: "accuracy", label: "Accuracy", read: getAccuracyValue, format: (v) => `${v}%` },
  { key: "chargesEarned", label: "Charges", read: (r) => r.chargesEarned, format: (v) => v },
]

function getVerdict(results, previous) {
  if (!previous) return { tone: "is-same", text: "Baseline recorded" }
  const delta = (results.score ?? 0) - (previous.score ?? 0)
  if (delta > 0) return { tone: "is-gain", text: `+${delta} score vs last run` }
  if (delta < 0) return { tone: "is-cost", text: `−${Math.abs(delta)} score vs last run` }
  return { tone: "is-same", text: "Even with last run" }
}

function RangeResults({ results, previous, previousBest, partsChanged, runNumber, loadoutName, modeLabel, onRunAgain, onExit }) {
  const verdict = getVerdict(results, previous)
  const best = Math.max(previousBest ?? 0, results.score)
  const newBest = previousBest != null && results.score > previousBest
  const prevLabel = previous ? (partsChanged ? "Old parts" : `Run ${runNumber - 1}`) : "Previous"
  const latestLabel = previous && partsChanged ? "New parts" : `Run ${runNumber}`
  return (
    <div className="armoryRangeResults" role="dialog" aria-label="Range results">
      <p className="armoryRangeResultsEyebrow">Test complete · Run {runNumber}</p>
      <div className={`armoryRangeDuel ${verdict.tone}`} aria-hidden="true">
        <div className={`armoryRangeDuelPlate isPrev ${previous ? "" : "isEmpty"}`}>
          <span className="armoryRangeDuelLabel">{prevLabel}</span>
          <strong className="armoryRangeDuelScore">{previous ? previous.score ?? 0 : "—"}</strong>
        </div>
        <span className="armoryRangeDuelVs">VS</span>
        <div className="armoryRangeDuelPlate isLatest">
          <span className="armoryRangeDuelLabel">{latestLabel}</span>
          <strong className="armoryRangeDuelScore">{results.score ?? 0}</strong>
        </div>
      </div>
      <p className={`armoryRangeResultsVerdict ${verdict.tone}`}>{verdict.text}</p>
      <p className="armoryRangeResultsBuild">
        <strong>{loadoutName}</strong> · {modeLabel} rules
        <span className={`armoryRangeResultsMode ${partsChanged ? "isAB" : ""}`}>
          {!previous ? "First sample" : partsChanged ? "A/B: parts changed" : "Repeat: same parts"}
        </span>
      </p>
      <div className="armoryRangeResultsTable" role="table" aria-label="Latest run versus previous run">
        <div className="armoryRangeResultsRow isHead" role="row">
          <span role="columnheader">{prevLabel}</span>
          <span role="columnheader">Stat</span>
          <span role="columnheader">{latestLabel}</span>
          <span role="columnheader">Change</span>
        </div>
        {RESULT_ROWS.map((row) => {
          const latest = row.read(results)
          const before = previous ? row.read(previous) : null
          if (row.bonus && !latest && !before) return null
          const delta = before === null ? null : latest - before
          const tone = row.key === "time" || delta === null || delta === 0 ? "is-same" : delta > 0 ? "is-gain" : "is-cost"
          const scale = row.key === "accuracy" ? 100 : Math.max(1, latest, before ?? 0)
          return (
            <div key={row.key} className={`armoryRangeResultsRow ${tone}`} role="row">
              <span role="cell" className="armoryRangeResultPrev">
                <b>{before === null ? "—" : row.format(before)}</b>
                <i className="armoryRangeResultBar isPrev" aria-hidden="true">
                  <em style={{ width: `${before === null ? 0 : Math.max(3, (before / scale) * 100)}%` }} />
                </i>
              </span>
              <span role="cell" className="armoryRangeResultLabel">{row.label}</span>
              <strong role="cell" className="armoryRangeResultValue">
                <i className="armoryRangeResultBar isLatest" aria-hidden="true">
                  <em style={{ width: `${Math.max(3, (latest / scale) * 100)}%` }} />
                </i>
                <b>{row.format(latest)}</b>
              </strong>
              <span role="cell" className={`armoryRangeResultDelta ${tone}`}>
                {delta === null ? "—" : `${delta > 0 ? "+" : delta < 0 ? "−" : "±"}${row.format(Math.abs(delta))}`}
              </span>
            </div>
          )
        })}
      </div>
      <p className="armoryRangeResultsNote">
        <strong>{newBest ? "New session best" : "Session best"} · {best}</strong>{" "}
        {results.score < best ? `Score ${best + 1 - results.score} more to beat it.` : "Swap a part or try another run."}
        {" "}Same target sequence. No XP, coins, or rank.
      </p>
      <div className="armoryRangeResultsActions">
        <button type="button" className="primaryButton" autoFocus onClick={onRunAgain}>
          Run it again
        </button>
        <button type="button" className="secondaryButton" onClick={onExit}>
          Adjust loadout
        </button>
      </div>
    </div>
  )
}

/**
 * The Test Range: clears the bench and runs a live 10-second sample of the
 * current build with the real engine, then reports an ephemeral, unrewarded
 * readout. It writes nothing to history, lifetime stats, or the server.
 */
export default function ArmoryTestRange({
  isOpen,
  playerId,
  previewLabel,
  emitFeedback,
  roundRules,
  modeLabel,
  loadoutName,
  runToken,
  onRunAgain,
  onExit,
  buttonSkinClass = "",
  buttonSkinImageSrc = "",
  buttonSkinImageScale = 100,
  arenaThemeClass = "theme-default",
}) {
  const rangeRef = useOverlayDismiss(isOpen, onExit)
  const [sessionSeed] = useState(createRandomSeed)
  const historyKey = JSON.stringify([playerId, roundRules?.loadoutSnapshot?.loadoutId ?? loadoutName, modeLabel])
  const trialSeed = rangeHistory.get(historyKey)?.trialSeed ?? sessionSeed
  const range = useArmoryRangeRound({ roundRules, isActive: isOpen, runToken, trialSeed, emitFeedback })
  // runToken restarts at 1 each time the Armory mounts, but the history below
  // lives for the whole session, so tag runs with this mount's id as well.
  const [mountId] = useState(() => { rangeMountCounter += 1; return rangeMountCounter })
  const runKey = `${mountId}:${runToken}`

  // A cosmetic rename does not change the rules or installed parts.
  const rulesKey = JSON.stringify(roundRules ?? {}, (key, value) => key === "loadoutName" ? undefined : value)
  const isRunDone = isOpen
    && range.phase === RANGE_PHASE.DONE
    && Boolean(range.results)
    && range.completedRunToken === runToken

  useEffect(() => {
    if (!isRunDone) return
    const entry = rangeHistory.get(historyKey)
    if (entry?.token === runKey) return
    rangeHistory.set(historyKey, {
      trialSeed, token: runKey, results: range.results, rulesKey, previous: entry?.results ?? null,
      previousRulesKey: entry?.rulesKey ?? null, count: (entry?.count ?? 0) + 1,
      best: Math.max(entry?.best ?? 0, range.results.score), previousBest: entry?.best,
    })
    if (entry && range.results.score > entry.best) emitFeedback?.(FEEDBACK_EVENTS.ACHIEVEMENT)
  }, [historyKey, rulesKey, isRunDone, range.results, runKey, trialSeed, emitFeedback])

  if (!isOpen) return null

  const historyEntry = rangeHistory.get(historyKey)
  const previousBest = historyEntry?.token === runKey ? historyEntry.previousBest : historyEntry?.best
  const previousResults = historyEntry?.token === runKey
    ? historyEntry.previous
    : historyEntry?.results ?? null
  const previousRulesKey = historyEntry?.token === runKey ? historyEntry.previousRulesKey : historyEntry?.rulesKey ?? null
  const partsChanged = Boolean(previousResults) && previousRulesKey !== null && previousRulesKey !== rulesKey
  const runNumber = historyEntry?.token === runKey ? historyEntry.count : (historyEntry?.count ?? 0) + 1
  const isDone = range.phase === RANGE_PHASE.DONE
  const isCountingDown = range.phase === RANGE_PHASE.COUNTDOWN

  return (
    <div ref={rangeRef} className="armoryRange" role="group" tabIndex={-1} aria-label="Test range">
      <header className="armoryRangeHeader">
        <div className="armoryRangeHeaderCopy">
          <p className="armoryRangeEyebrow">{previewLabel ? `Trying ${previewLabel} · Not installed` : "Test Range"}</p>
          <h2 className="armoryRangeTitle">{loadoutName} · {modeLabel}</h2>
        </div>
        <ul className="armoryRangeParts" aria-label={previewLabel ? "Trial parts" : "Installed parts"}>
          {Object.values(roundRules?.loadoutSnapshot?.moduleIds ?? {}).map(getPassiveModuleById).filter(Boolean).map((part) => (
            <li key={part.id} title={part.label} aria-label={part.label}>
              <PartEmblem partId={part.id} slotId={part.slotId} size={38} />
            </li>
          ))}
        </ul>
        <button type="button" className="secondaryButton" onClick={onExit}>
          Exit Range
        </button>
      </header>

      <div className="armoryRangeStage">
        <RangeReadout range={range} />

        <div className="armoryRangeArenaWrap">
          <GameArena
            {...range.arenaProps}
            arenaThemeClass={arenaThemeClass}
            buttonSkinClass={buttonSkinClass}
            buttonSkinImageSrc={buttonSkinImageSrc}
            buttonSkinImageScale={buttonSkinImageScale}
            roundOverlay={isCountingDown ? (
              <div className="armoryRangeCountdown" aria-hidden="true">
                <span className="armoryRangeCountdownValue">{range.countdownValue || "Go"}</span>
              </div>
            ) : null}
          />

          {isDone ? (
            <RangeResults results={range.results} previous={previousResults} previousBest={previousBest} partsChanged={partsChanged} runNumber={runNumber} loadoutName={loadoutName} modeLabel={modeLabel} onRunAgain={onRunAgain} onExit={onExit} />
          ) : null}
        </div>

        <PowerupTray {...range.powerupTrayProps} variant="arcade" />
      </div>
    </div>
  )
}
