import { PowerEmblem } from "../../../components/art/GameIcons.jsx"
import "./powerupArcade.css"

const SEGMENT_COUNT = 5

function getFilledSegments({ charges, streak, awardEvery }) {
  if (charges > 0) return SEGMENT_COUNT

  const safeAwardEvery = Math.max(1, Number(awardEvery) || 1)
  const hitsPerSegment = safeAwardEvery / SEGMENT_COUNT
  return Math.floor((streak % safeAwardEvery) / hitsPerSegment)
}

function getPowerupState(powerup, charges, isTimedRound) {
  if (powerup.timeLimitReached) return { label: "Time limit", tone: "idle" }
  if (!isTimedRound && powerup.effectType === "time_boost") {
    return { label: "No timer", tone: "idle" }
  }

  if (powerup.effectType === "combo_surge" && powerup.comboSurgeHitsRemaining > 0) {
    return {
      label: `${powerup.comboSurgeHitsRemaining} hits left`,
      tone: "active",
    }
  }

  if (powerup.effectType === "guard_charge" && powerup.isGuardActive) {
    return {
      label: "Guard active",
      tone: "active",
    }
  }

  if (powerup.effectType === "second_wind" && powerup.isSecondWindActive) {
    return {
      label: "Wind active",
      tone: "active",
    }
  }

  if (charges > 0) {
    return {
      label: "Ready",
      tone: "ready",
    }
  }

  return {
    label: powerup.isPlaying ? "Charging" : "Unavailable",
    tone: "idle",
  }
}

// Short visible status for the arcade slot. The aria-label keeps the full state.
function getArcadeStatus({ powerupState, charges, streak, awardEvery, isPlaying }) {
  if (powerupState.tone === "ready") return charges > 1 ? `Ready ×${charges}` : "Ready"
  if (powerupState.tone !== "idle" || !isPlaying || powerupState.label !== "Unavailable" && powerupState.label !== "Charging") return powerupState.label

  const safeAwardEvery = Math.max(1, Number(awardEvery) || 1)
  const hitsLeft = safeAwardEvery - (streak % safeAwardEvery)
  return `${hitsLeft} ${hitsLeft === 1 ? "hit" : "hits"} left`
}

function ArcadePowerSlot({ slot, onUsePowerup }) {
  const { powerup, canUse, isActive, isRecentlyActivated, isTimedActive, powerupState, filledSegments, ariaLabel, activatedPowerup, status } = slot
  const tone = isTimedActive || isActive ? "active" : canUse ? "ready" : "idle"

  return (
    <button
      type="button"
      className={`arcadePower power-${powerup.id} is-${tone} ${powerup.label?.length > 9 ? "isLongLabel" : ""} ${canUse ? "ready" : ""} ${isActive ? "active" : ""} ${isRecentlyActivated ? "justActivated" : ""} ${isTimedActive ? "timedActive" : ""}`}
      style={isTimedActive ? { "--active-ms": `${activatedPowerup.durationMs}ms` } : undefined}
      onClick={() => onUsePowerup?.(powerup.id)}
      aria-label={ariaLabel}
      aria-keyshortcuts={powerup.slotKey}
      disabled={!canUse}
      data-state={powerupState.tone}
    >
      <span className="arcadePowerArt" aria-hidden="true">
        <PowerEmblem powerupId={powerup.id} size={96} />
      </span>
      <span className="arcadePowerCopy" aria-hidden="true">
        <strong className="arcadePowerLabel">{powerup.label}</strong>
        <small className="arcadePowerStatus">
          {isTimedActive ? (
            <i key={activatedPowerup.sequence} className="arcadePowerRing" />
          ) : null}
          {status}
        </small>
        <span className="arcadePowerCharge">
          {Array.from({ length: SEGMENT_COUNT }, (_, index) => (
            <i key={index} className={index < filledSegments ? "on" : ""} />
          ))}
        </span>
      </span>
      <kbd className="arcadePowerKey" aria-hidden="true">{powerup.slotKey}</kbd>
    </button>
  )
}

function ClassicPowerSlot({ slot, onUsePowerup }) {
  const { powerup, charges, canUse, isActive, isRecentlyActivated, isTimedActive, powerupState, filledSegments, ariaLabel, activatedPowerup } = slot

  return (
    <button
      type="button"
      className={`powerupItem power-${powerup.id} ${canUse ? "ready" : ""} ${isActive ? "active" : ""} ${isRecentlyActivated ? "justActivated" : ""} ${isTimedActive ? "timedActive" : ""}`}
      style={isTimedActive ? { "--active-ms": `${activatedPowerup.durationMs}ms` } : undefined}
      onClick={() => onUsePowerup?.(powerup.id)}
      aria-label={ariaLabel}
      aria-keyshortcuts={powerup.slotKey}
      disabled={!canUse}
    >
      {isTimedActive ? (
        <span key={activatedPowerup.sequence} className="powerupActiveFlag" aria-hidden="true">
          <i className="powerupActiveRing" />
          Active
        </span>
      ) : null}
      <div className="powerupTop">
        <div className="powerupHeading">
          <div className="powerupLead">
            <div className="powerupSlotBadge" aria-hidden="true">
              {powerup.slotKey}
            </div>
            <span className="powerupIconWrap" aria-hidden="true">
              <PowerEmblem powerupId={powerup.id} size={30} />
            </span>
          </div>
          <div className="powerupHeadingCopy">
            <strong className="powerupLabel">{powerup.label}</strong>
            <span className={`powerupStateLabel powerupStateLabel-${powerupState.tone}`}>
              {powerupState.label}
            </span>
          </div>
        </div>
        {charges > 1 ? <div className="powerupCount">x{charges}</div> : null}
      </div>

      <div className="powerupBottom">
        <div className="powerupSegmentBar" aria-hidden="true">
          {Array.from({ length: SEGMENT_COUNT }, (_, index) => (
            <div
              key={index}
              className={`powerupSegment ${index < filledSegments ? "filled" : ""}`}
            />
          ))}
        </div>
      </div>
    </button>
  )
}

/**
 * variant="arcade" renders the approved A2 angled tray (gameplay-approved.html).
 * variant="classic" keeps the original card tray, which the Armory range restyles.
 */
export default function PowerupTray({
  powerupSlots = [],
  streak = 0,
  isPlaying = false,
  isTimedRound = true,
  activatedPowerup = null,
  activePowers = {},
  onUsePowerup,
  variant = "classic",
}) {
  const isArcade = variant === "arcade"
  const isUsable = (powerup) => !powerup.timeLimitReached && (isTimedRound || powerup.effectType !== "time_boost")
  const readyPowerup = powerupSlots.find((powerup) => isUsable(powerup) && (powerup.charges ?? 0) > 0)
  const coachMessage = activatedPowerup?.id
    ? `${activatedPowerup.label} activated — watch the arena cue.`
    : readyPowerup && isPlaying
      ? `${readyPowerup.label} ready — press ${readyPowerup.slotKey} or tap its slot.`
      : ""

  const slots = powerupSlots.map((powerup) => {
    const charges = powerup.charges ?? 0
    const isActive = powerup.effectType === "combo_surge"
      ? powerup.comboSurgeHitsRemaining > 0
      : (powerup.effectType === "guard_charge" && powerup.isGuardActive)
        || (powerup.effectType === "second_wind" && powerup.isSecondWindActive)
    const canUse = isPlaying && isUsable(powerup) && charges > 0
    const isRecentlyActivated = activatedPowerup?.id === powerup.id
    const cue = activePowers[powerup.id] ?? (isRecentlyActivated ? activatedPowerup : null)
    const isTimedActive = cue?.durationMs > 0
    const powerupState = isTimedActive
      ? { label: "Active", tone: "active" }
      : getPowerupState({ ...powerup, isPlaying }, charges, isTimedRound)
    const chargeSegments = getFilledSegments({ charges, streak, awardEvery: powerup.awardEvery })

    return {
      powerup,
      charges,
      canUse,
      isActive,
      isRecentlyActivated,
      isTimedActive,
      powerupState,
      // The arcade bar reads full while a power is running, as in the mockup.
      filledSegments: isArcade && (isTimedActive || isActive) ? SEGMENT_COUNT : chargeSegments,
      activatedPowerup: cue,
      ariaLabel: `${powerup.label}: ${powerupState.label}${charges > 1 ? `, ${charges} charges` : ""}. Shortcut ${powerup.slotKey}`,
      status: isArcade
        ? getArcadeStatus({ powerupState, charges, streak, awardEvery: powerup.awardEvery, isPlaying })
        : null,
    }
  })

  const Slot = isArcade ? ArcadePowerSlot : ClassicPowerSlot

  return (
    <section
      className={`powerupHotbar${isArcade ? " arcadeTray" : ""}`}
      aria-label="Power hotbar"
    >
      <div className={isArcade ? "arcadeTrayRow" : "powerupTray"}>
        {slots.map((slot) => (
          <Slot key={slot.powerup.slotKey} slot={slot} onUsePowerup={onUsePowerup} />
        ))}
      </div>
      <p className="powerupCoach" aria-live="polite" aria-atomic="true">
        {coachMessage}
      </p>
    </section>
  )
}
