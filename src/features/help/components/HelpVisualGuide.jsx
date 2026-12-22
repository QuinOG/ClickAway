import { Link } from "react-router-dom"

import { LOADOUT_POWERUPS } from "../../../constants/buildcraft.js"
import { PowerupGlyph } from "../../buildcraft/loadoutBuildcraftGlyphIcons.jsx"

function StripArt({ name }) {
  return <img src={`/art/help-strip/${name}.png`} alt="" loading="lazy" decoding="async" />
}

const ROUND_STRIP = [
  { id: "pick", title: "Pick a mode", art: "pick", text: "Practice to learn, Casual for XP and coins, Ranked to climb." },
  { id: "count", title: "Count in", art: "count", shout: ["3", "2", "1"], text: "Hit Start. A 3-second countdown lets you center up." },
  { id: "chase", title: "Hit and chain", art: "chase", shout: ["x4"], text: "Click the target as it jumps. Keys 1, 2, 3 fire your powers." },
  { id: "cash", title: "Cash in", art: "cash", text: "Score, grade and rewards land. Play again or switch modes." },
]

// A comic page: four connected panels, read in order.
export function HelpRoundStrip() {
  return (
    <ol className="guideComic" aria-label="How a round goes" data-reveal="">
      {ROUND_STRIP.map(({ id, title, art, shout = [], text }, index) => (
        <li key={id} className="guidePanel" data-step={id} style={{ "--i": index }}>
          <div className="guidePanel-art" aria-hidden="true">
            <StripArt name={art} />
            {shout.map((word, order) => <em key={word} style={{ "--n": order }}>{word}</em>)}
          </div>
          <div className="guidePanel-caption">
            <h3><span aria-hidden="true">{index + 1}</span>{title}</h3>
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

const RULES = [
  { id: "hit", title: "Hit", art: "hit", shout: "+1", text: "Click the target. Every hit scores and the target shrinks a little." },
  { id: "combo", title: "Chain", art: "combo", shout: "x2", text: "Keep hitting without missing. Every few hits your multiplier climbs: x2, x3, x4…" },
  { id: "miss", title: "Miss", art: "miss", shout: "Miss!", text: "An unprotected miss breaks streak. Base costs: Casual 1 point, Ranked 2; parts and powers can change this." },
]

export function HelpRuleCards() {
  return (
    <div className="guideRules" data-reveal="">
      {RULES.map(({ id, title, art, shout, text }, index) => (
        <article key={id} className="guideRule" data-rule={id} style={{ "--i": index }}>
          <div className="guideRule-art" aria-hidden="true">
            <i />
            <StripArt name={art} />
            <em>{shout}</em>
          </div>
          <h3>{title}</h3>
          <p>{text}</p>
        </article>
      ))}
    </div>
  )
}

// Illustrated power pictures and the card colour that suits each one.
const POWERUP_ART = {
  time_boost: ["time", "#5be38a"],
  size_boost: ["grow", "#ff9a36"],
  freeze_movement: ["freeze", "#7fe3ff"],
  magnet_center: ["magnet", "#ff6b81"],
  combo_surge: ["combo", "#ffcf4a"],
  guard_charge: ["guard", "#7db2ff"],
  second_wind: ["second-wind", "#b8f06c"],
  size_lock: ["steady", "#c9a2ff"],
  overclock: ["overclock", "#ff8ad4"],
}

export function HelpPowerupCards() {
  return (
    <div className="guidePowers" data-reveal="">
      {LOADOUT_POWERUPS.map((powerup, index) => {
        const [art, color] = POWERUP_ART[powerup.id] ?? []
        return (
          <article key={powerup.id} className="guidePowerCard" style={{ "--i": index, "--c": color }}>
            <span className="guidePowerCard-art" aria-hidden="true">
              {art
                ? <img src={`/art/powers/${art}.png`} alt="" width="256" height="256" loading="lazy" decoding="async" />
                : <PowerupGlyph powerupId={powerup.id} />}
            </span>
            <div className="guidePowerCard-text">
              <h3>
                <Link to={`/armory?part=${encodeURIComponent(powerup.id)}`} aria-label={`Preview ${powerup.label} in Armory`}>
                  {powerup.label}
                </Link>
              </h3>
              <p>{powerup.description}</p>
              <span className="guidePowerCard-meta">Charges every {powerup.awardEvery} hits in a row <b>Lv {powerup.unlockLevel}</b></span>
            </div>
          </article>
        )
      })}
    </div>
  )
}

const MODES = [
  { id: "practice", art: "raven", name: "Practice", time: "∞", miss: "0", stakes: "No stakes", note: "Free aim. Drills and personal bests, no rewards." },
  { id: "casual", art: "raccoon", name: "Casual", time: "30s", miss: "-1", stakes: "XP + coins", note: "The standard round. Push your best score." },
  { id: "ranked", art: "knight", name: "Ranked", time: "15s", miss: "-2", stakes: "Rank at stake", note: "Earn up to 4 extra seconds with Time boosts." },
]

export function HelpModeCards() {
  return (
    <div className="guideModes" data-reveal="">
      {MODES.map((mode, index) => (
        <article key={mode.id} className="guideMode" data-mode={mode.id} style={{ "--i": index }}>
          <i className="guideMode-panel" aria-hidden="true" />
          <div className="guideMode-art" aria-hidden="true">
            <img src={`/art/lobby/${mode.art}.webp`} alt="" width="1448" height="1086" loading="lazy" decoding="async" />
          </div>
          <div className="guideMode-text">
            <h3>{mode.name}</h3>
            <dl>
              <div><dt>Time</dt><dd>{mode.time}</dd></div>
              <div><dt>Miss</dt><dd>{mode.miss}</dd></div>
            </dl>
            <p><b>{mode.stakes}</b> {mode.note}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

const PROGRESSION_CARDS = [
  { id: "xp", title: "Earn XP", art: "xp", text: "Casual and Ranked rounds pay XP. Levels unlock powers and Armory parts." },
  { id: "coins", title: "Spend coins", art: "coin-shop", text: "Casual and Ranked pay coins. Spend them on skins in the Shop." },
  { id: "rank", title: "Climb ranks", art: "rank", text: "After placements, Ranked performance determines RR gains or losses. Fill the bar to move up a division." },
]

// Three props standing on one arena floor.
export function HelpProgressionCards() {
  return (
    <div className="guideFloor" data-reveal="">
      {PROGRESSION_CARDS.map(({ id, title, art, text }, index) => (
        <article key={id} className="guideProp" data-prop={id} style={{ "--i": index }}>
          <div className="guideProp-art" aria-hidden="true"><StripArt name={art} /></div>
          <h3>{title}</h3>
          <p>{text}</p>
        </article>
      ))}
    </div>
  )
}

const ACCOUNT_CARDS = [
  { id: "profile", title: "Profile", art: "profile", text: "Your competitor card: division, attributes and trophies." },
  { id: "history", title: "History", art: "ticket", text: "Saved rounds show score, rewards, and ranked results. Browse older rounds with the page controls." },
  { id: "ladder", title: "Ladder", art: "plates", text: "Compare ranked players across five boards. Use Around Me to find your position." },
]

// Three passes hanging from a rail.
export function HelpAccountCards() {
  return (
    <div className="guideRail" data-reveal="">
      {ACCOUNT_CARDS.map(({ id, title, art, text }, index) => (
        <article key={id} className="guidePass" style={{ "--i": index }}>
          <div className="guidePass-art" aria-hidden="true"><StripArt name={art} /></div>
          <h3>{title}</h3>
          <p>{text}</p>
        </article>
      ))}
    </div>
  )
}
