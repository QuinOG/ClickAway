import { useEffect, useRef, useState } from "react"
import { MIN_CLICK_INTERVAL_MS } from "../game/engine/roundEngine.js"
import { MotionConfig } from "motion/react"
import { useOutletContext } from "react-router-dom"
import { useFeedbackPreferences } from "../app/useFeedbackPreferences.js"
import { FeedbackPreferencesContext } from "../app/feedbackPreferencesContextValue.js"
import ClickAwayBrand from "../components/ClickAwayBrand.jsx"
import AchievementTile from "../components/achievements/AchievementTile.jsx"
import RankCrest from "../components/art/RankCrest.jsx"
import { FEEDBACK_EVENTS, playHitFeedback } from "../constants/feedbackEvents.js"
import { DIFFICULTIES } from "../constants/gameModesConfig.js"
import { SHOP_ITEMS } from "../constants/shopCatalog.js"
import { evaluateAchievements } from "../game/achievements/evaluateAchievements.js"
import { ACHIEVEMENT_REWARDS } from "../game/achievements/rewards.js"
import { getComboMultiplier } from "../utils/gameMath.js"
import { getRankProgress, RANK_DIVISIONS, TOP_RANK_MIN_MMR } from "../utils/rankUtils.js"
import { UNLOCK_WALL_PARTS } from "../utils/unlockWallUtils.js"
import ArmoryUnlockCeremony from "../features/armory/components/ArmoryUnlockCeremony.jsx"
import GameArena from "../features/game/components/GameArena.jsx"
import GameHud from "../features/game/components/GameHud.jsx"
import { CountdownOverlay } from "../features/game/components/roundOverlays/CountdownOverlay.jsx"
import { GameOverOverlay } from "../features/game/components/roundOverlays/GameOverOverlay.jsx"
import PromotionModal from "../features/game/components/roundOverlays/PromotionModal.jsx"
import RewardsModal from "../features/game/components/roundOverlays/RewardsModal.jsx"
import "../styles/components/armory-collection.css"
import "../styles/components/armory-experiences.css"
import "../styles/components/armory-dialogs.css"
import "./devPage.css"

const scenes = ["Rank", "Results", "Rewards", "Arena", "Countdown", "Achievements", "Armory", "Loading", "Sound"]
const divisions = [...RANK_DIVISIONS, { label: "Deadeye", minMmr: TOP_RANK_MIN_MMR }]
const skins = SHOP_ITEMS.filter(item => item.type === "button_skin")
const themes = SHOP_ITEMS.filter(item => item.type === "arena_theme")
const initial = {
  division: 8, rr: 22, placement: false, particles: 48, delay: 640,
  coins: 56, xp: 310, score: 250, save: "saved", outcome: "Personal best",
  size: 80, dim: 40, streak: 5, seconds: 12, skin: 0, theme: 0, gold: false,
  mode: 2, part: 0, reward: 0, earned: true, volume: 50, pitch: 100,
  speed: 1, reduced: false, loop: false,
}

function Countdown({ mode, speed }) {
  const [digit, setDigit] = useState(3)
  const { emitFeedback } = useFeedbackPreferences()
  useEffect(() => {
    emitFeedback(digit ? FEEDBACK_EVENTS.COUNTDOWN_TICK : FEEDBACK_EVENTS.COUNTDOWN_GO)
    if (!digit) return
    const id = setTimeout(() => setDigit(digit - 1), 1000 / speed)
    return () => clearTimeout(id)
  }, [digit, emitFeedback, speed])
  return <CountdownOverlay modeId={mode.id} modeLabel={mode.label} countdownValue={digit} isGoCue={!digit} />
}

function Arena({ config }) {
  const { emitFeedback } = useFeedbackPreferences()
  const lastAccepted = useRef(null)
  const [inputTrace, setInputTrace] = useState("")
  const [press, setPress] = useState({ count: 0, position: 0, hit: false, perfect: false, score: 0, delta: 0 })
  const skin = skins[config.skin]
  const { size, gold, seconds } = config
  const streak = press.count && !press.hit ? 0 : config.streak
  const [x, y] = [[50, 50], [25, 32], [75, 60], [40, 75]][press.position % 4]
  function tap(event, hit) {
    const now = Date.now()
    const gap = lastAccepted.current === null ? null : now - lastAccepted.current
    const guarded = gap !== null && gap < MIN_CLICK_INTERVAL_MS
    const type = hit ? "Hit" : "Miss"
    setInputTrace([type, gap === null ? null : gap + " ms", guarded ? "Ignored" : "Counted"].filter(Boolean).join(" · "))
    if (guarded) return
    lastAccepted.current = now
    const box = event.target.closest("button")?.getBoundingClientRect()
    const perfect = hit && Math.hypot(event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2) <= size / 6
    const arena = event.target.closest(".arena").getBoundingClientRect()
    if (hit) playHitFeedback(emitFeedback, config.streak, perfect, "preview-" + now)
    else emitFeedback(FEEDBACK_EVENTS.MISS)
    const delta = hit ? getComboMultiplier(config.streak) * (gold ? 3 : 1) * (perfect ? 2 : 1) : -Math.min(2, press.score)
    setPress({ x: event.clientX - arena.left, y: event.clientY - arena.top, count: press.count + 1, position: press.position + Number(hit), hit, perfect, score: press.score + delta, delta })
  }
  const factor = getComboMultiplier(streak)
  const feedback = !press.hit ? { type: "miss", value: press.delta || "Miss" } : {
    id: press.count, x: press.x, y: press.y,
    type: "hit" + (gold ? " gold" : press.perfect ? " bullseye" : ""),
    value: "+" + press.delta, detail: press.perfect ? "Perfect!" : gold ? "Gold" : "",
  }
  return <div className="appShell isLiveRound devArena" style={{ "--arena-dim": config.dim / 100 }}>
    <output className="devInputTrace">{inputTrace || "Input guard " + MIN_CLICK_INTERVAL_MS + " ms"}</output>
    <div className="gameScreen">
      <GameHud score={press.score} timeLeft={seconds} roundDurationSeconds={15} modeLabel="Ranked"
        streak={streak} comboMultiplier={factor} bestStreak={config.streak} isPlaying />
      <GameArena arenaThemeClass={themes[config.theme].effectClass} isGold={gold} streak={streak}
        buttonSkinClass={skin.effectClass} buttonSkinImageSrc={skin.imageSrc} buttonSkinImageScale={skin.gameImageScale}
        buttonStyle={{ width: size, height: size, left: x + "%", top: y + "%", transform: "translate(-50%, -50%)" }}
        targetSpawnSequence={press.count} onButtonClick={event => tap(event, true)} onArenaClick={event => tap(event, false)}
        finalSeconds={seconds <= 5 ? seconds : null} clickFeedbackItems={press.count ? [feedback] : []} />
    </div>
  </div>
}

function Sounds({ config }) {
  const { preferences, previewFeedback, unlockFeedback, stopFeedback } = useFeedbackPreferences()
  const [status, setStatus] = useState("Select a cue to hear it at the preview volume.")
  async function play(key, event) {
    const unlocked = await unlockFeedback()
    if (!unlocked) return setStatus("Audio unavailable. Check browser sound permissions.")
    previewFeedback(event, { pitch: config.pitch / 100 },
      { ...preferences, muted: false, haptics: false, masterVolume: config.volume / 100, sfxVolume: 1 })
    setStatus(key.replaceAll("_", " ").toLowerCase())
  }
  return <div className="devSounds">
    <p role="status">{status}</p>
    <button onClick={stopFeedback}>Stop sound</button>
    {Object.entries(FEEDBACK_EVENTS).map(([key, event]) =>
      <button key={key} onClick={() => play(key, event)}>{key.toLowerCase().replaceAll("_", " ")}</button>)}
  </div>
}

function Scene({ scene, config: c, replay, change, set }) {
  const rank = getRankProgress(divisions[c.division].minMmr + c.rr)
  const previous = getRankProgress(Math.max(0, divisions[c.division].minMmr - 2))
  const reward = ACHIEVEMENT_REWARDS[c.reward]
  const rewards = {
    preview: true, allowsCoinRewards: true, allowsLevelProgression: true, allowsRankProgression: true,
    playerLevel: 6, playerCoins: 129, playerXpIntoLevel: 245, playerXpToNextLevel: 105,
    roundXpEarned: c.xp, roundCoinsEarned: c.coins, roundRankDelta: rank.mmr - previous.mmr,
    previousRankProgress: previous, projectedRankProgress: rank, projectedRankLabel: rank.tierLabel,
  }
  switch (scene) {
    case "Rank":
      return <PromotionModal preview isPlacementReveal={c.placement || !c.division}
        currentRankLabel={previous.tierLabel} projectedRankLabel={rank.tierLabel} projectedRankProgress={rank}
        roundRankDelta={rewards.roundRankDelta} confettiCount={c.particles} confettiDelay={c.delay / c.speed}
        buttonLabel="View Results" onContinue={() => change("Results")}
        secondaryLabel="View Rewards" onSecondary={() => change("Rewards")} />
    case "Results":
      return <GameOverOverlay {...rewards} roundSaveStatus={c.save} verified={c.save === "saved"}
        modeLabel="Ranked" selectedModeId="hard" hits={36} misses={2} bestStreak={21} bullseyes={14}
        accuracy="95%" avgReactionMs={315} bestReactionMs={133} score={c.score}
        bestScore={c.outcome === "Personal best" ? Math.max(0, c.score - 10) : c.score + 20}
        isDuel={c.outcome.startsWith("Duel")} ownedItemIds={[reward.id]}
        completedChallenge={c.outcome.startsWith("Duel") ? { status: "completed", replayScore: c.score + (c.outcome === "Duel loss" ? 5 : -5), challengerWon: c.outcome === "Duel loss" } : null}
        newAchievementIds={[reward.achievementId]} primaryActionLabel="Replay" onPrimaryAction={replay}
        secondaryActionLabel="Rewards" onSecondaryAction={() => change("Rewards")} />
    case "Rewards":
      return <RewardsModal {...rewards} onContinue={() => change("Countdown")} />
    case "Arena": return <Arena config={c} />
    case "Countdown": return <Countdown mode={DIFFICULTIES[c.mode]} speed={c.speed} />
    case "Loading":
      return <div className="sessionArrival"><h1><ClickAwayBrand /></h1>
        <div className="sessionProgress"><span /></div><p>Loading arena…</p></div>
    case "Achievements": {
      const goals = evaluateAchievements({}, { persistedUnlockedIds: c.earned ? [reward.achievementId] : [] })
      return <AchievementTile achievement={goals.find(goal => goal.id === reward.achievementId)} />
    }
    case "Armory":
      return <div className="armoryScene armoryBoard devArmory"><ArmoryUnlockCeremony preview part={UNLOCK_WALL_PARTS[c.part]} remainingCount={1}
        onInstallNow={replay} onRackIt={() => { set("part", (c.part + 1) % UNLOCK_WALL_PARTS.length); replay() }} /></div>
    case "Sound": return <Sounds config={c} />
  }
}

export default function DevPage() {
  const [scene, setScene] = useState("Rank")
  const [run, setRun] = useState(0)
  const [c, setConfig] = useState(initial)
  const [copied, setCopied] = useState("")
  const frame = useRef(null)
  const feedback = useFeedbackPreferences()
  const { onOpenSettings, inspectMotion, setInspectMotion } = useOutletContext() ?? {}
  const replay = () => setRun(value => value + 1)
  function set(key, value) {
    setConfig(previous => ({ ...previous, [key]: value }))
    setCopied("")
  }
  function change(value) {
    setScene(value)
    setCopied("")
    replay()
  }
  useEffect(() => {
    if (!c.loop || scene === "Sound") return
    const timer = setInterval(() => setRun(value => value + 1), Math.max(4800, 4500 / c.speed))
    return () => clearInterval(timer)
  }, [scene, c.loop, c.speed])
  useEffect(() => {
    const node = frame.current
    function sync() {
      for (const effect of node.getAnimations?.({ subtree: true }) ?? []) {
        if (effect.animationName && effect.playbackRate !== c.speed) effect.updatePlaybackRate(c.speed)
      }
    }
    sync()
    node.addEventListener("animationstart", sync)
    return () => node.removeEventListener("animationstart", sync)
  }, [c.speed, scene, run])
  async function copy() {
    try {
      await navigator.clipboard.writeText(JSON.stringify({ scene, ...c, skinName: skins[c.skin].name,
        rewardName: ACHIEVEMENT_REWARDS[c.reward].name, tier: divisions[c.division].label }, null, 2))
      setCopied("Settings copied")
    } catch {
      setCopied("Clipboard unavailable")
    }
  }
  function slider(key, label, min, max, suffix = "", step = 1) {
    return <label>{label}<output>{c[key]}{suffix}</output>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={c[key]}
        onChange={event => set(key, Number(event.target.value))} /></label>
  }
  function toggle(key, label) {
    return <label><input type="checkbox" checked={c[key]} onChange={event => set(key, event.target.checked)} />{label}</label>
  }
  function select(key, label, items) {
    return <label>{label}<select aria-label={label} value={c[key]} onChange={event => set(key, typeof c[key] === "number" ? Number(event.target.value) : event.target.value)}>
      {items.map((item, i) => <option key={i} value={typeof c[key] === "number" ? i : item}>{item.name ?? item.label ?? item}</option>)}
    </select></label>
  }
  const reduced = c.reduced || feedback.effectivePreferences.reduceMotion
  return <div className="devPage">
    <header><h1>Dev menu</h1><p>Local previews only. Scores, unlocks and game settings stay unchanged.</p></header>
    <nav aria-label="Preview scene">{scenes.map(name =>
      <button key={name} aria-pressed={scene === name} onClick={() => change(name)}>{name}</button>)}</nav>
    <div className="devBench">
      <aside aria-label="Preview controls">
        {scene !== "Sound" && <><button className="devReplay" onClick={replay}>Replay scene</button>
          {toggle("loop", "Loop")}{toggle("reduced", "Reduced motion")}
          {slider("speed", "CSS animation speed", .25, 2, "×", .25)}</>}
        {["Rank", "Rewards", "Results"].includes(scene) && <>
          {select("division", "Rank division", divisions)}
          {slider("rr", "Division progress", 0, 99, " RR")}</>}
        {scene === "Rank" && <>
          {toggle("placement", "First placement")}
          {slider("particles", "Particles per side", 0, 100)}
          {slider("delay", "Burst delay", 0, 2000, " ms", 10)}</>}
        {scene === "Results" && <>
          {select("outcome", "Result", ["Personal best", "Standard", "Duel win", "Duel loss"])}
          {select("save", "Save state", ["saved", "saving", "failed", "checking", "unconfirmed"])}
          {slider("score", "Score", 0, 1500)}</>}
        {["Rewards", "Results"].includes(scene) && <>
          {slider("xp", "XP gained", 0, 1500, "", 5)}
          {slider("coins", "Coins earned", 0, 500)}</>}
        {scene === "Arena" && <>
          {select("skin", "Button skin", skins)}{select("theme", "Arena theme", themes)}
          {slider("size", "Target size", 10, 130, " px")}{slider("dim", "Background dimming", 0, 75, "%")}
          {slider("streak", "Streak", 0, 30)}{slider("seconds", "Seconds left", 1, 15)}
          {toggle("gold", "Gold target")}</>}
        {scene === "Countdown" && select("mode", "Mode", DIFFICULTIES)}
        {["Achievements", "Results"].includes(scene) && select("reward", "Achievement reward", ACHIEVEMENT_REWARDS)}
        {scene === "Achievements" && toggle("earned", "Earned")}
        {scene === "Armory" && select("part", "Unlock part", UNLOCK_WALL_PARTS)}
        {scene === "Sound" && <>
          {slider("volume", "Preview volume", 0, 100, "%")}
          {slider("pitch", "Pitch", 50, 150, "%")}
          <p>Playing a cue bypasses mute for that cue only.</p></>}
        <div className="devTools"><button onClick={copy}>Copy settings</button>
          <button onClick={() => { setConfig(initial); change(scene) }}>Reset</button></div>
        <span role="status">{copied}</span>
        <label><input type="checkbox" checked={inspectMotion} onChange={event => setInspectMotion(event.target.checked)} />Inspect page animations</label>
        <p>Open another page to pause, replay or scrub active CSS animations. Disabled during live rounds.</p>
        {onOpenSettings && <button onClick={onOpenSettings}>Device settings</button>}
      </aside>
      <div className="devDisplay">
        <div ref={frame} className="devStage" data-scene={scene} data-reduced={reduced}>
          <FeedbackPreferencesContext.Provider value={{ ...feedback, effectivePreferences: { ...feedback.effectivePreferences, reduceMotion: reduced } }}>
            <MotionConfig reducedMotion={reduced ? "always" : "user"}>
              <Scene key={scene + run} scene={scene} config={c} replay={replay} change={change} set={set} />
            </MotionConfig>
          </FeedbackPreferencesContext.Provider>
        </div>
        {scene === "Rank" && <div className="devRanks">{divisions.map((rank, index) =>
          <button key={rank.label} aria-label={rank.label} title={rank.label} aria-pressed={index === c.division}
            onClick={() => { set("division", index); replay() }}><RankCrest rank={rank.label} /></button>)}</div>}
      </div>
    </div>
  </div>
}
