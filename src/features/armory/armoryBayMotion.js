import { useLayoutEffect, useRef } from "react"

// Movement for the open bay: parts fly between the shelf and the bay, drop in
// on a loadout swap, and slam down on install. Everything here is decoration.
// React owns the real state, so each effect may be skipped or cut short.

const BACK = "cubic-bezier(.2,1.6,.4,1)"
const OUT = "cubic-bezier(.15,.8,.3,1)"
const FLY_STEPS = 24
const COUNT_UP_MS = 420

function isMotionReduced() {
  return document.documentElement.dataset.motionReduced === "true"
    || Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
}

function play(node, keyframes, options) {
  return node?.animate?.(keyframes, { easing: OUT, fill: "backwards", ...options })
}

function boxOf(node) {
  const rect = node?.getBoundingClientRect()
  if (!rect?.width || !rect.height) return null
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width: node.offsetWidth,
    height: node.offsetHeight,
  }
}

// Adds a short-lived node above the page and removes it when its animation ends.
function addFlourish(className, box, layer) {
  const node = document.createElement("span")
  node.className = className
  node.setAttribute("aria-hidden", "true")
  Object.assign(node.style, {
    left: `${box.x - box.width / 2}px`,
    top: `${box.y - box.height / 2}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  })
  document.body.append(node)
  layer.add(node)
  return node
}

function removeAfter(node, animation, layer) {
  const remove = () => {
    node.remove()
    layer.delete(node)
  }
  if (!animation) remove()
  else animation.finished.then(remove, remove)
}

// Carries a copy of the art from one box to another along an arc.
function fly(src, from, to, { duration, delay = 0, lift, spin }, layer) {
  if (!src || !from || !to) return false
  const node = addFlourish("armoryFlyingPart", from, layer)
  const image = document.createElement("img")
  image.src = src
  image.alt = ""
  node.append(image)
  const endScale = Math.min(to.width / from.width, to.height / from.height)
  const frames = Array.from({ length: FLY_STEPS + 1 }, (_, step) => {
    const time = step / FLY_STEPS
    const eased = time < 0.5 ? 2 * time * time : 1 - (-2 * time + 2) ** 2 / 2
    const x = (to.x - from.x) * eased
    const y = (to.y - from.y) * eased - 4 * lift * time * (1 - time)
    return { transform: `translate(${x}px, ${y}px) rotate(${spin * (1 - eased)}deg) scale(${1 + (endScale - 1) * eased})` }
  })
  removeAfter(node, play(node, frames, { duration, delay, easing: "linear", fill: "both" }), layer)
  return true
}

function getBayParts(bay) {
  return {
    frame: bay?.querySelector(".armoryBayFrame"),
    hero: bay?.querySelector(".armoryModBayPart"),
    star: bay?.querySelector(".armoryBayStar"),
    plate: bay?.querySelector(".armoryModBayName"),
  }
}

function spinStar(star, delay = 0) {
  play(star, [{ scale: 0, rotate: "-60deg" }, { scale: 1, rotate: "0deg" }], { duration: 480, delay, easing: BACK })
}

function slamPlate(plate, delay = 0) {
  play(plate, [{ scale: "0 1" }, { scale: "1 1" }], { duration: 420, delay, easing: BACK })
}

function dropIn(bay, delay) {
  const { hero, star, plate } = getBayParts(bay)
  play(hero, [
    { translate: "0 -520px", rotate: "-16deg", scale: "1 1" },
    { translate: "0 0", rotate: "0deg", scale: "1.14 .84", offset: 0.6 },
    { translate: "0 0", scale: ".96 1.05", offset: 0.8 },
    { translate: "0 0", rotate: "0deg", scale: "1 1" },
  ], { duration: 460, delay })
  spinStar(star, delay + 200)
  slamPlate(plate, delay + 240)
}

function openBay(bay, grid, fromRight) {
  const { hero, star } = getBayParts(bay)
  bay?.querySelectorAll(".armoryModTile").forEach((tile, index) => {
    play(tile, [{ translate: `${fromRight ? 260 : -260}px 0`, opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 360, delay: index * 45 })
  })
  play(hero, [{ scale: ".9 1.08" }, { scale: "1.08 .93", offset: 0.55 }, { scale: "1 1" }], { duration: 480 })
  spinStar(star)
  play(grid.querySelector(".armoryConsole"), [{ scale: "1 .1", opacity: 0 }, { scale: "1 1", opacity: 1 }], { duration: 520, easing: BACK })
}

function swapPart(bay, previousId, shownId, previousSrc, layer) {
  const { hero, star, plate } = getBayParts(bay)
  const heroBox = boxOf(hero)
  const tileArt = (partId) => bay.querySelector(`[data-part-id="${partId}"] .gameArt`)
  fly(previousSrc, heroBox, boxOf(tileArt(previousId)), { duration: 340, lift: 60, spin: 0 }, layer)
  const isFlying = fly(hero?.getAttribute("src"), boxOf(tileArt(shownId)), heroBox, { duration: 430, delay: 60, lift: 120, spin: -200 }, layer)
  const landing = isFlying ? 480 : 0
  if (isFlying) play(hero, [{ opacity: 0 }, { opacity: 0 }], { duration: landing })
  play(hero, [{ scale: "1.18 .8" }, { scale: ".95 1.06", offset: 0.5 }, { scale: "1 1" }], { duration: 300, delay: landing })
  spinStar(star, landing)
  slamPlate(plate, landing)
}

function slamInstall(bay, layer) {
  const { frame, hero, star } = getBayParts(bay)
  play(hero, [
    { translate: "0 0", scale: "1 1" },
    { translate: "0 -96px", scale: ".94 1.08", offset: 0.4 },
    { translate: "0 0", scale: "1.2 .78", offset: 0.62 },
    { translate: "0 0", scale: ".96 1.05", offset: 0.82 },
    { translate: "0 0", scale: "1 1" },
  ], { duration: 520 })
  play(frame, [{ translate: "0 0" }, { translate: "0 8px" }, { translate: "-5px -4px" }, { translate: "4px 2px" }, { translate: "0 0" }], { duration: 240, delay: 320 })
  play(star, [{ scale: 1 }, { scale: 1.25 }, { scale: 1 }], { duration: 360, delay: 320 })
  play(bay?.querySelector(".armoryModBayBar small"), [{ scale: 0.4 }, { scale: 1 }], { duration: 360, delay: 320, easing: BACK })

  const heroBox = boxOf(hero)
  if (!heroBox) return
  const center = { x: heroBox.x, y: heroBox.y + heroBox.height * 0.3 }
  const ring = addFlourish("armoryBurstRing", { ...center, width: 160, height: 60 }, layer)
  removeAfter(ring, play(ring, [{ scale: 0.3, opacity: 1 }, { scale: 3, opacity: 0 }], { duration: 480, delay: 320, fill: "both" }), layer)
  for (let index = 0; index < 14; index += 1) {
    const angle = (index / 14) * Math.PI * 2
    const reach = 150 + (index % 3) * 45
    const bit = addFlourish("armoryBurstBit", { ...center, width: 14, height: 14 }, layer)
    removeAfter(bit, play(bit, [
      { translate: "0 0", scale: 1, opacity: 1 },
      { translate: `${Math.cos(angle) * reach}px ${Math.sin(angle) * reach * 0.7}px`, rotate: "220deg", scale: 0.2, opacity: 0 },
    ], { duration: 480, delay: 320, fill: "both" }), layer)
  }
}

// Rolls changed stats from the installed number to the previewed one. The
// final text always goes back to exactly what React rendered.
function countUpStats(grid) {
  const values = [...grid.querySelectorAll(".armoryBuildStat:is(.is-gain, .is-cost)")].flatMap((row) => {
    const from = parseFloat(row.querySelector("dd i")?.textContent.replace("x", ""))
    const textNode = row.querySelector("dd b")?.firstChild
    const finalText = textNode?.nodeValue
    const match = finalText?.match(/^(x?)([\d.]+)(.*)$/)
    if (!match || Number.isNaN(from)) return []
    const decimals = match[2].split(".")[1]?.length ?? 0
    return [{ textNode, finalText, from, to: Number(match[2]), decimals, prefix: match[1], suffix: match[3], written: finalText }]
  })
  if (!values.length) return undefined

  let frameId = 0
  const restore = () => values.forEach((value) => {
    // React may have already written a newer value; leave that one alone.
    if (value.textNode.nodeValue === value.written) value.textNode.nodeValue = value.finalText
  })
  const startedAt = performance.now()
  const tick = (now) => {
    const progress = Math.min(1, Math.max(0, (now - startedAt) / COUNT_UP_MS))
    if (progress === 1) {
      restore()
      return
    }
    values.forEach((value) => {
      if (value.textNode.nodeValue !== value.written) return
      value.written = `${value.prefix}${(value.from + (value.to - value.from) * progress).toFixed(value.decimals)}${value.suffix}`
      value.textNode.nodeValue = value.written
    })
    frameId = requestAnimationFrame(tick)
  }
  frameId = requestAnimationFrame(tick)
  return () => {
    cancelAnimationFrame(frameId)
    restore()
  }
}

export function useArmoryBayMotion(gridRef, { loadoutId, focusIndex, shownIds, installedIds }) {
  const previousRef = useRef(null)
  const layerRef = useRef(new Set())
  const shownKey = shownIds.join("|")
  const installedKey = installedIds.join("|")

  useLayoutEffect(() => {
    const grid = gridRef.current
    const previous = previousRef.current
    const shown = shownKey.split("|")
    const installed = installedKey.split("|")
    const bays = [...(grid?.querySelectorAll(".armoryModBay") ?? [])]
    const heroSources = bays.map((bay) => getBayParts(bay).hero?.getAttribute("src"))
    previousRef.current = { loadoutId, focusIndex, shown, installed, heroSources }
    if (!grid?.animate || isMotionReduced()) return undefined

    if (!previous || previous.loadoutId !== loadoutId) {
      bays.forEach((bay, index) => dropIn(bay, index * 110))
      return undefined
    }

    const bay = bays[focusIndex]
    const isPartSwapped = previous.shown[focusIndex] !== shown[focusIndex]
    if (previous.focusIndex !== focusIndex) {
      openBay(bay, grid, focusIndex > previous.focusIndex)
    } else if (isPartSwapped) {
      swapPart(bay, previous.shown[focusIndex], shown[focusIndex], previous.heroSources[focusIndex], layerRef.current)
    } else if (previous.installed[focusIndex] !== installed[focusIndex]) {
      slamInstall(bay, layerRef.current)
    }
    return isPartSwapped ? countUpStats(grid) : undefined
  }, [gridRef, loadoutId, focusIndex, shownKey, installedKey])

  useLayoutEffect(() => {
    const layer = layerRef.current
    return () => layer.forEach((node) => node.remove())
  }, [])
}
