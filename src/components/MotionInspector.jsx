import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import "./motionInspector.css"

// Only control CSS keyframes. Leave transitions, JS clocks and game state alone.
export default function MotionInspector({ onClose }) {
  const [paused, setPaused] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [position, setPosition] = useState(0)
  const [top, setTop] = useState(false)
  const tracked = useRef(new Map())

  useEffect(() => {
    const originals = tracked.current
    function sync() {
      const current = new Set(document.getAnimations().filter(effect => effect.animationName))
      for (const effect of originals.keys()) {
        if (!current.has(effect)) originals.delete(effect)
      }
      for (const effect of current) {
        if (!originals.has(effect)) {
          if (effect.playState !== "running") continue
          originals.set(effect, effect.playbackRate)
        }
        effect.updatePlaybackRate(speed)
        if (paused) effect.pause()
        else if (effect.playState === "paused") effect.play()
      }
    }
    sync()
    document.addEventListener("animationstart", sync)
    return () => document.removeEventListener("animationstart", sync)
  }, [paused, speed])

  useEffect(() => {
    const originals = tracked.current
    return () => {
      for (const [effect, rate] of originals) {
        effect.updatePlaybackRate(rate)
        if (effect.playState === "paused") effect.play()
      }
      originals.clear()
    }
  }, [])

  function seek(percent, freeze) {
    setPosition(percent)
    setPaused(freeze)
    for (const effect of tracked.current.keys()) {
      const timing = effect.effect?.getComputedTiming()
      if (!Number.isFinite(timing?.duration) || effect.playState === "idle") continue
      effect.currentTime = timing.delay + timing.duration * percent / 100
      if (freeze) effect.pause()
      else effect.play()
    }
  }

  return <aside className="motionInspector" aria-label="CSS animation inspector" data-top={top}>
    <Link to="/dev">Dev menu</Link>
    <button onClick={() => setTop(!top)}>Move {top ? "down" : "up"}</button>
    <button onClick={onClose}>Close</button>
    <button onClick={() => seek(0, false)}>Replay</button>
    <button onClick={() => setPaused(!paused)}>{paused ? "Resume" : "Pause"}</button>
    <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
      {[.1, .25, .5, 1, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}
    </select>
    <label>CSS frame {position}%<input aria-label="CSS frame" type="range" value={position}
      onChange={e => seek(Number(e.target.value), true)} /></label>
  </aside>
}
