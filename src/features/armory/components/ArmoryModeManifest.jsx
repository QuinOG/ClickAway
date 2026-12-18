import { getExactMetric } from "../armoryExactMetrics.js"

const MODE_ICONS = { easy: "practice", normal: "casual", hard: "ranked" }

/**
 * Mode matrix (Phase 8): the active build's five readouts across all three
 * modes at once. Each value already reads against that mode's own baseline
 * (buildLoadoutPresentation derives summaryStats from the mode/build delta),
 * so "Forgiving" in Practice and "Forgiving" in Ranked both mean "safer than
 * this mode's default."
 */
const METRIC_READERS = {
  "Aim Window": (rules) => rules.initialButtonSize,
  "Shrink Pace": (rules) => 1 - rules.shrinkFactor,
  "Combo Ramp": (rules) => rules.comboStep,
  "Miss Cost": (rules) => rules.missPenalty,
  "Power Tempo": (rules) => rules.powerupAwardMultiplier,
}
const MODE_PRESSURE = { easy: 1, normal: 2, hard: 3 }

function getBarPercent(label, rules, modePresentations) {
  const read = METRIC_READERS[label]
  if (!read) return null
  const max = Math.max(...modePresentations.map(({ presentation }) => Number(read(presentation.roundRules)) || 0))
  if (max <= 0) return 6
  return Math.max(6, Math.round(((Number(read(rules)) || 0) / max) * 100))
}

export default function ArmoryModeManifest({ loadoutName, modePresentations = [] }) {
  if (!modePresentations.length) return null

  const statLabels = modePresentations[0].presentation.summaryStats.map((stat) => stat.label)

  return (
    <section className="acxMatrix" aria-label="Mode manifest">
      <header className="acxMatrixHead">
        <span className="acxKicker">Across modes</span>
        <h3 className="acxMatrixTitle">{loadoutName}</h3>
      </header>

      <div className="acxMatrixGrid">
        {modePresentations.map(({ mode, presentation }) => {
          const pressure = MODE_PRESSURE[mode.id] ?? 2
          return (
            <article
              key={mode.id}
              className={`armoryModeManifestColumn acxModeCard mode-${mode.id}`}
              data-identity={(presentation.identity.label || "Balanced").toLowerCase()}
            >
              <header className="acxModeHead">
                <span className="acxModeArt" aria-hidden="true">
                  <img src={`/art/icons/${MODE_ICONS[mode.id] ?? "casual"}.png`} alt="" width="56" height="56" decoding="async" />
                </span>
                <span className="acxModeTitles">
                  <strong className="acxModeName">{mode.label}</strong>
                  <span className="acxModeIdentity">{presentation.titleLine}</span>
                </span>
                <span className="acxPressure" aria-label={`Pressure ${pressure} of 3`}>
                  {[1, 2, 3].map((pip) => <i key={pip} className={pip <= pressure ? "isOn" : ""} />)}
                </span>
              </header>

              <dl className="acxModeStats">
                {statLabels.map((label) => {
                  const stat = presentation.summaryStats.find((candidate) => candidate.label === label)
                  const barPercent = getBarPercent(label, presentation.roundRules, modePresentations)

                  return (
                    <div key={label} className="acxModeStat">
                      <dt className="acxModeStatLabel">{label}</dt>
                      <dd className="acxModeStatValue">
                        <strong>{getExactMetric(label, presentation.roundRules).text}</strong>
                        <small>{stat?.value ?? "—"}</small>
                      </dd>
                      {barPercent !== null ? (
                        <dd className="acxBar" aria-hidden="true"><i style={{ width: `${barPercent}%` }} /></dd>
                      ) : null}
                    </div>
                  )
                })}
              </dl>

              <p className="acxModeBestFor">{presentation.bestFor}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
