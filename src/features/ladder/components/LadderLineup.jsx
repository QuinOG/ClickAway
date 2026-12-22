import { useRef, useState, useSyncExternalStore } from "react"
import { motion as Motion, useReducedMotion } from "motion/react"
import { Link } from "react-router-dom"
import PlayerPortrait from "../../../components/art/PlayerPortrait.jsx"
import { getDefaultPilotPortraitKey } from "../../../constants/pilotPortraits.js"
import { getRankImageSrc } from "../../../utils/rankUtils.js"
import { formatLadderStat, getClimbProgress } from "../ladderFormat.jsx"
import "../lineup.css"

const compact = globalThis.matchMedia?.("(max-width: 760px)")
function watchWidth(listener) {
  compact?.addEventListener("change", listener)
  return () => compact?.removeEventListener("change", listener)
}
const smallScreen = () => Boolean(compact?.matches)
const icons = { bestScore: "icons/ladder", bestStreak: "powers/combo", accuracy: "icons/play", reaction: "powers/time" }
const colors = ["#ffd96b", "#ff9c47", "#ff78af", "#8dffae", "#7feaff"]

function stat(player, key) {
  return player?.[key] == null ? "—" : formatLadderStat(player, key)
}

function Fighter({ player, board, field, right }) {
  const { profileImage, username, rankProgress } = player
  const skin = profileImage?.imageSrc?.match(/^\/skins\/(racoon|brick|riot|hex|volt|lumen)\.png$/)?.[1]
  const pilot = skin || profileImage?.pilotPortrait || getDefaultPilotPortraitKey(username)
  const art = !skin && profileImage?.imageSrc ? profileImage.imageSrc : `/art/ladder/${pilot}.webp`
  const badge = icons[board] ? `/art/${icons[board]}.png` : getRankImageSrc(rankProgress?.tierLabel) || "/art/icons/ladder.png"
  return (
    <div className={`luFighter ${right ? "luRight" : ""}`} aria-hidden="true">
      <img src={art} alt="" draggable={false} />
      <div className="luHeld"><img src={badge} alt="" />{stat(player, field)}</div>
    </div>
  )
}

export default function LadderLineup({ rows, self, isSelf, board, boards, columns, onBoard, onPlay, selectedName, onSelect }) {
  const reduceMotion = useReducedMotion()
  const mobile = useSyncExternalStore(watchWidth, smallScreen)
  const [dueling, setDueling] = useState(false)
  const selfIndex = rows.findIndex(isSelf)
  const selected = rows.findIndex(row => row.username === selectedName)
  const initial = selfIndex > 0 ? selfIndex - 1 : selfIndex === 0 && rows.length > 1 ? 1 : 0
  const index = selected >= 0 ? selected : initial
  const drag = useRef(null)
  const wheel = useRef(0)
  const swiped = useRef(false)
  const count = mobile ? 3 : 9
  const start = Math.max(0, Math.min(index - Math.floor(count / 2), rows.length - count))
  const visible = rows.slice(start, start + count)
  const rival = rows[index]
  const own = isSelf(rival)
  const field = columns[boards.findIndex(item => item.key === board)].key
  const climb = getClimbProgress(self.rankProgress)
  const move = delta => onSelect(rows[Math.max(0, Math.min(rows.length - 1, index + delta))].username)

  return (
    <section className="lineup" aria-label="Pilot face-off">
      <div className="luStrip"
        onKeyDown={event => {
          const delta = { ArrowLeft: -1, ArrowRight: 1, Home: -rows.length, End: rows.length }[event.key]
          if (!delta) return
          event.preventDefault()
          move(delta)
          event.currentTarget.focus()
        }}
        tabIndex={0} role="group" aria-label="Browse pilots with left and right arrows"
        onWheel={event => {
          const now = performance.now()
          if (now < wheel.current || !event.deltaX && !event.shiftKey) return
          wheel.current = now + 150
          move(Math.sign(event.deltaX || event.deltaY))
        }}
        onPointerDown={event => {
          swiped.current = false
          drag.current = event.clientX
        }}
        onClickCapture={event => {
          if (swiped.current && event.detail) event.stopPropagation()
        }}
        onPointerCancel={() => { drag.current = null }}
        onPointerUp={event => {
          if (drag.current == null) return
          const distance = drag.current - event.clientX
          drag.current = null
          if (Math.abs(distance) < 24) return
          move(Math.sign(distance) * Math.max(1, Math.round(Math.abs(distance) / 110)))
          swiped.current = true
        }}
      >
        <button aria-label="Earlier pilot" disabled={!index} onClick={() => move(-1)}>‹</button>
        {visible.map((player, i) => (
          <Motion.button layout={reduceMotion ? false : "position"} transition={{ duration: 0.22 }}
            className="luCard" key={player.userId || player.username}
            style={{ "--tilt": (i - (visible.length - 1) / 2) * 1.8 + "deg" }}
            aria-label={`Face ${player.username}`} aria-pressed={player === rival}
            onClick={() => onSelect(player.username)}>
            <small>#{player.rank}</small>
            <PlayerPortrait name={player.username} profileImage={isSelf(player) ? self.profileImage : player.profileImage} size={100} />
            <span>{isSelf(player) ? "You" : player.username}</span>
          </Motion.button>
        ))}
        <button aria-label="Later pilot" disabled={index === rows.length - 1} onClick={() => move(1)}>›</button>
      </div>
      <Fighter player={self} board={board} field={field} />
      {own ? (
        <div className="luGoal">
          <img src={getRankImageSrc(self.rankProgress?.nextTierLabel) || "/art/icons/ladder.png"} alt="" />
          {climb.text}
        </div>
      ) : <Fighter key={rival.username} player={rival} board={board} field={field} right />}
      <div className="luStats">
        <strong>{own ? "You" : "VS"}</strong>
        {columns.map(({ key, label }, i) => {
          const mine = self[key], theirs = own ? null : rival[key]
          const diff = mine == null || theirs == null ? 0 : (mine - theirs) * (key === "bestReactionMs" ? -1 : 1)
          return (
            <button key={key} style={{ "--tone": colors[i] }} aria-pressed={boards[i].key === board}
              aria-label={`Rank by ${label}. You ${stat(self, key)}${own ? "" : ", " + rival.username + " " + stat(rival, key)}`}
              onClick={event => {
                onSelect(rival.username)
                onBoard(boards[i].key, event.currentTarget)
              }}>
              <b className={diff > 0 ? "luWin" : ""}>{stat(self, key)}</b>
              <span>{label}</span>
              <b className={diff < 0 ? "luWin" : ""}>{own ? "" : stat(rival, key)}</b>
            </button>
          )
        })}
      </div>
      <div className="luPlate">
        <h2>{self.rank > 0 && <small>#{self.rank}</small>} {self.username}</h2>
        <p>{self.rankProgress?.tierLabel} · {climb.text}</p>
        <div className="luMeter"><i style={{ width: climb.percent + "%" }} /></div>
        <button className="ladderMixCta" onClick={onPlay}>Play ranked</button>
      </div>
      <div className="luPlate luRight" aria-live="polite">
        {own ? <><h2>Your spot</h2><p>Pick another pilot to compare.</p></> : <>
          <h2><small>#{rival.rank}</small> {rival.username}</h2>
          <p>{rival.rankLabel} · Level {rival.level} · {rival.rankedRounds} ranked rounds</p>
          <button className="ladderMixCta" onClick={() => setDueling(true)}>Duel {rival.username}</button>
        </>}
      </div>
      {dueling && <dialog ref={node => { if (node && !node.open) node.showModal() }}
        onClose={() => setDueling(false)} className="luDialog" aria-label={`Duel ${rival.username}`}>
        <Fighter player={self} board={board} field={field} />
        <Fighter player={rival} board={board} field={field} right />
        <strong>VS</strong>
        <p>{self.username} vs {rival.username}</p>
        <Link className="ladderMixCta" to={`/challenges?rival=${encodeURIComponent(rival.username)}`}>Pick a replay</Link>
        <button onClick={event => event.currentTarget.closest("dialog").close()}>Back to Ladder</button>
      </dialog>}
    </section>
  )
}
