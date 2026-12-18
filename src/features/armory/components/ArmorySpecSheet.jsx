import { PowerEmblem } from "../../../components/art/GameIcons.jsx"
import { getProfileStats } from "../armorySpecRatings.js"
import { useOverlayDismiss } from "../useOverlayDismiss.js"
import ArmoryCollectionPartRow from "./ArmoryCollectionPartRow.jsx"

/**
 * The build's spec sheet: installed part art, the plain-language read
 * (strengths, tradeoffs, powerup timing), a rated profile with exact values,
 * and the build's field record.
 */
function ArmorySpecSheetProfile({ roundRules }) {
  return (
    <section className="acxCard" aria-label="Performance profile">
      <h3 className="acxCardTitle">Performance profile</h3>
      <ul className="acxProfile">
        {getProfileStats(roundRules).map((stat) => (
          <li
            key={stat.key}
            className={`acxProfileRow ${stat.rating >= 7 ? "isHigh" : stat.rating <= 3 ? "isLow" : ""}`}
          >
            <span className="acxProfileLabel">{stat.label}</span>
            <span className="acxBar" aria-hidden="true"><i style={{ width: `${stat.rating * 10}%` }} /></span>
            <span className="acxProfileValue">{stat.value}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ArmorySpecSheetFieldRecord({ loadoutStats }) {
  if (!loadoutStats || loadoutStats.totalRounds <= 0) {
    return (
      <section className="acxCard">
        <h3 className="acxCardTitle">Field record</h3>
        <p className="acxEmpty">No field data yet. Take it to the arena.</p>
      </section>
    )
  }

  const attempts = loadoutStats.totalHits + loadoutStats.totalMisses
  const accuracyPercent = attempts > 0 ? Math.round((loadoutStats.totalHits / attempts) * 100) : null
  const rankedWinRate = loadoutStats.rankedRounds > 0
    ? Math.round((loadoutStats.rankedWins / loadoutStats.rankedRounds) * 100)
    : null
  const tiles = [
    { key: "best", label: "Best score", value: loadoutStats.bestScore.toLocaleString(), isHero: true },
    { key: "streak", label: "Best streak", value: loadoutStats.bestStreak },
    { key: "rounds", label: "Rounds", value: loadoutStats.totalRounds },
    accuracyPercent !== null ? { key: "acc", label: "Accuracy", value: `${accuracyPercent}%` } : null,
  ].filter(Boolean)

  return (
    <section className="acxCard">
      <h3 className="acxCardTitle">Field record</h3>
      <div className="acxRecordTiles">
        {tiles.map((tile) => (
          <div key={tile.key} className={`acxRecordTile ${tile.isHero ? "isHero" : ""}`}>
            <strong>{tile.value}</strong>
            <span>{tile.label}</span>
          </div>
        ))}
      </div>
      {rankedWinRate !== null ? (
        <p className="acxNote">
          Ranked record {loadoutStats.rankedWins}/{loadoutStats.rankedRounds} ({rankedWinRate}%)
        </p>
      ) : null}
    </section>
  )
}

export default function ArmorySpecSheet({
  isOpen,
  onClose,
  loadoutName,
  modeLabel,
  presentation,
  loadoutStats = null,
}) {
  const dialogRef = useOverlayDismiss(isOpen, onClose)
  if (!isOpen) return null

  const { roundRules } = presentation

  return (
    <>
      <div className="armorySpecSheetScrim" onClick={onClose} aria-hidden="true" />
      <aside className="armorySpecSheet" ref={dialogRef} tabIndex={-1} aria-modal="true" role="dialog" aria-label="Loadout spec sheet">
        <header className="armorySpecSheetHeader">
          <div>
            <p className="armorySpecSheetEyebrow">Spec sheet · {modeLabel}</p>
            <h2 className="armorySpecSheetTitle">{loadoutName}</h2>
          </div>
          <button type="button" className="specSheetClose" onClick={onClose} aria-label="Close">
            Close
          </button>
        </header>

        <div className="acx acxSpec">
          <section className="acxSpecHero">
            <ArmoryCollectionPartRow moduleStack={presentation.moduleStack} size={88} />
            <p className="acxLead">{presentation.glanceText}</p>
            <p className="acxNote">{presentation.bestFor}</p>
          </section>

          <ArmorySpecSheetProfile roundRules={roundRules} />

          <section className="acxCard">
            <h3 className="acxCardTitle">Strengths &amp; tradeoffs</h3>
            <ul className="acxChips">
              {presentation.strengths.map((item) => <li key={item} className="acxChip is-gain">{item}</li>)}
              {presentation.tradeoffs.map((item) => <li key={item} className="acxChip is-cost">{item}</li>)}
            </ul>
          </section>

          <section className="acxCard">
            <h3 className="acxCardTitle">Power timing</h3>
            <ol className="acxPowers">
              {presentation.powerSlots.map((powerSlot, index) => (
                <li key={`${powerSlot.id}-${index + 1}`} className="acxPower">
                  <kbd className="acxKey">{index + 1}</kbd>
                  <span className="acxPowerArt" aria-hidden="true">
                    <PowerEmblem powerupId={powerSlot.id} size={40} />
                  </span>
                  <span className="acxPowerBody">
                    <strong>{powerSlot.label}</strong>
                    <span>{powerSlot.cadenceLabel}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <ArmorySpecSheetFieldRecord loadoutStats={loadoutStats} />
        </div>
      </aside>
    </>
  )
}
