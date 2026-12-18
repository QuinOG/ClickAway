import { useId } from "react"
import {
  BuildIdentityGlyph,
} from "../../buildcraft/loadoutBuildcraftGlyphIcons.jsx"
import { getExactMetric } from "../armoryExactMetrics.js"
import ArmoryModeManifest from "./ArmoryModeManifest.jsx"
import ArmoryCollectionPartRow from "./ArmoryCollectionPartRow.jsx"
import { useOverlayDismiss } from "../useOverlayDismiss.js"

function CompareBuild({ label, loadout, presentation, isCompared = false }) {
  return (
    <article className={`armoryCompareMachine acxBuild ${isCompared ? "isGhost isCompared" : "isActive"}`} data-lead={label}>
      <header className="acxBuildHead">
        <span className="acxBuildTag">{label}</span>
        <strong className="acxBuildName">{loadout.name}</strong>
        <span className="acxBuildIdentity">
          <span className="acxBuildIdentityGlyph" aria-hidden="true"><BuildIdentityGlyph identity={presentation.identity.label} /></span>
          {presentation.titleLine}
        </span>
      </header>
      <ArmoryCollectionPartRow moduleStack={presentation.moduleStack} size={64} label={`${loadout.name} parts`} />
    </article>
  )
}

// Exact rule rows for the bench; `better` says which direction wins.
const COMPARE_ROWS = [
  { label: "Aim Window", better: "higher" },
  { label: "Shrink Pace", better: "lower" },
  { label: "Combo Ramp", better: "lower" },
  { label: "Miss Cost", better: "lower" },
  { label: "Power Tempo", better: "lower" },
  {
    label: "Starting Charges",
    better: "higher",
    metric: (rules) => {
      const value = Number(rules.startingPowerupCharges) || 0
      return { value, text: `${value} per power`, digits: 0, suffix: " per power" }
    },
  },
  {
    label: "Min Target",
    better: "higher",
    metric: (rules) => ({ value: Number(rules.minButtonSize) || 0, text: `${Number(rules.minButtonSize) || 0}px`, digits: 0, suffix: "px" }),
  },
  {
    label: "Score Mult",
    better: "higher",
    metric: (rules) => {
      const value = Number(rules.scoreMultiplier) || 1
      return { value, text: `x${value.toFixed(2)}`, digits: 2, suffix: "x" }
    },
  },
]

const TONE_COPY = { "is-gain": "Compared loadout is better", "is-cost": "Compared loadout is worse", "is-same": "No change" }

function CompareNumbers({ activeName, comparedName, activeRules, comparedRules }) {
  return (
    <table className="acxStatTable" aria-label="Exact rules, active versus compared loadout">
      <thead>
        <tr className="acxStatHead">
          <th scope="col">Rule</th>
          <th scope="col"><span className="acxStatHeadTag">Active</span>{activeName}</th>
          <th scope="col"><span className="acxStatHeadTag">Compared</span>{comparedName}</th>
          <th scope="col">Change</th>
        </tr>
      </thead>
      <tbody>
        {COMPARE_ROWS.map((row) => {
          const read = row.metric ?? ((rules) => getExactMetric(row.label, rules))
          const active = read(activeRules ?? {})
          const compared = read(comparedRules ?? {})
          const diff = Number((compared.value - active.value).toFixed(active.digits))
          const tone = diff === 0 ? "is-same" : (row.better === "higher" ? diff > 0 : diff < 0) ? "is-gain" : "is-cost"
          const sign = diff > 0 ? "+" : "−"
          return (
            <tr key={row.label} className={`armoryCompareInstrument acxStatRow ${tone}`}>
              <th scope="row" className="acxStatLabel">{row.label}</th>
              <td className="acxStatValue" data-side="Active">{active.text}</td>
              <td className="acxStatValue isGhost isCompared" data-side="Compared">{compared.text}</td>
              <td className="acxStatChange">
                <span className={`armoryCompareInstrumentDelta acxDelta ${tone}`} title={TONE_COPY[tone]}>
                  {diff === 0 ? "Same" : `${sign}${Math.abs(diff).toFixed(active.digits)}${active.suffix}`}
                </span>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function LoadoutCompareView({ activeLoadout, activePresentation, comparedLoadout, comparedPresentation }) {
  if (!comparedLoadout || !comparedPresentation) {
    return (
      <p className="acxEmpty">
        Choose another loadout to compare against your active loadout.
      </p>
    )
  }

  return (
    <div className="acxBay">
      <div className="acxBuilds">
        <CompareBuild label="Active" loadout={activeLoadout} presentation={activePresentation} />
        <span className="acxVersus" aria-hidden="true">VS</span>
        <CompareBuild label="Compared" loadout={comparedLoadout} presentation={comparedPresentation} isCompared />
      </div>

      <CompareNumbers
        activeName={activeLoadout.name}
        comparedName={comparedLoadout.name}
        activeRules={activePresentation.roundRules}
        comparedRules={comparedPresentation.roundRules}
      />

      <div className="acxTraitColumns">
        {[
          { slotKey: "active", label: activeLoadout.name, tag: "Active", presentation: activePresentation },
          { slotKey: "compared", label: comparedLoadout.name, tag: "Compared", presentation: comparedPresentation },
        ].map(({ slotKey, label, tag, presentation }) => (
          <section key={slotKey} className={`acxTraitColumn is-${slotKey}`}>
            <h3 className="armoryCompareSpecColumnTitle acxTraitTitle"><span className="acxBuildTag">{tag}</span>{label}</h3>
            <div className="acxTraitGroup">
              <span className="acxKicker">Strengths</span>
              <ul className="acxChips">
                {presentation.strengths.map((item) => <li key={item} className="acxChip is-gain">{item}</li>)}
              </ul>
            </div>
            <div className="acxTraitGroup">
              <span className="acxKicker">Tradeoffs</span>
              <ul className="acxChips">
                {presentation.tradeoffs.map((item) => <li key={item} className="acxChip is-cost">{item}</li>)}
              </ul>
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

/**
 * The Compare Bench (Phase 8): reads which loadout wins for which mode without
 * a cluttered KPI wall. Presentation derivation stays pure here — the bench
 * holds no state of its own beyond which view and compared loadout the
 * controller points it at, so nothing about a comparison is ever persisted.
 */
export default function ArmoryCompareBench({
  isOpen,
  onClose,
  view,
  onChangeView,
  modeLabel,
  activeLoadout,
  activePresentation,
  comparedLoadout,
  comparedPresentation,
  ghostLoadout,
  ghostPresentation,
  modePresentations,
}) {
  const dialogRef = useOverlayDismiss(isOpen, onClose)
  const tabsId = useId()
  const resolvedComparedLoadout = comparedLoadout ?? ghostLoadout ?? null
  const resolvedComparedPresentation = comparedPresentation ?? ghostPresentation ?? null
  function handleTabKeyDown(event) {
    const tabs = ["bay", "matrix"]
    const index = tabs.indexOf(view)
    const nextIndex = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key]
    if (nextIndex === undefined) return
    event.preventDefault()
    onChangeView(tabs[nextIndex])
    event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[nextIndex].focus()
  }
  if (!isOpen) return null

  return (
    <>
      <div className="armoryCompareScrim" onClick={onClose} aria-hidden="true" />
      <section className="armoryCompareBench" ref={dialogRef} tabIndex={-1} aria-modal="true" role="dialog" aria-label="Compare bench">
        <header className="armoryCompareHeader">
          <div>
            <p className="armoryCompareEyebrow">Compare Bench · {modeLabel}</p>
            <h2 className="armoryCompareTitle">Which loadout, for which mode?</h2>
          </div>
          <button type="button" className="secondaryButton" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="acx acxCompare">
        <div className="acxTabs" role="tablist" aria-label="Compare view">
          <button
            type="button"
            role="tab"
            id={`${tabsId}-bay`}
            aria-controls={`${tabsId}-panel`}
            tabIndex={view === "bay" ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            aria-selected={view === "bay"}
            className={`acxTab ${view === "bay" ? "isActive" : ""}`}
            onClick={() => onChangeView("bay")}
          >
            Loadout vs. Loadout
          </button>
          <button
            type="button"
            role="tab"
            id={`${tabsId}-matrix`}
            aria-controls={`${tabsId}-panel`}
            tabIndex={view === "matrix" ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            aria-selected={view === "matrix"}
            className={`acxTab ${view === "matrix" ? "isActive" : ""}`}
            onClick={() => onChangeView("matrix")}
          >
            Mode Matrix
          </button>
        </div>

        <div role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-${view}`} className="acxPanel">
        {view === "matrix" ? (
          <ArmoryModeManifest loadoutName={activeLoadout.name} modePresentations={modePresentations} />
        ) : (
          <LoadoutCompareView
            activeLoadout={activeLoadout}
            activePresentation={activePresentation}
            comparedLoadout={resolvedComparedLoadout}
            comparedPresentation={resolvedComparedPresentation}
          />
        )}
        </div>
        </div>
      </section>
    </>
  )
}

