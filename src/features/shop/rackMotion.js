/*
 * Shop rack animations. Everything here is decoration on top of a finished
 * render, so each function does nothing when motion is reduced or when the
 * browser has no Element.animate.
 */
const BACK = "cubic-bezier(.2,1.6,.4,1)"
const OUT = "cubic-bezier(.15,.8,.3,1)"
const PRISM_REST = "0 0 calc(var(--depth) * -1)"

export function canAnimateRack() {
  if (typeof Element === "undefined" || typeof Element.prototype.animate !== "function") return false
  if (document.documentElement.dataset.motionReduced === "true") return false
  return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
}

function play(element, frames, duration, options = {}) {
  return element?.animate(frames, { duration, fill: "backwards", ...options })
}

// Fixed layer above the page for pieces that fly between areas. Never takes clicks.
function addToLayer(node, x, y) {
  let layer = document.querySelector(".rackShopFx")
  if (!layer) {
    layer = document.createElement("div")
    layer.className = "rackShopFx"
    layer.setAttribute("aria-hidden", "true")
    document.body.append(layer)
  }
  node.style.left = `${x}px`
  node.style.top = `${y}px`
  layer.append(node)
  return node
}

export function clearRackEffects() {
  document.querySelector(".rackShopFx")?.remove()
}

function removeAfter(animation, node) {
  if (!animation) return node.remove()
  animation.onfinish = () => node.remove()
  animation.oncancel = () => node.remove()
}

function centerOf(rect) {
  return [rect.left + rect.width / 2, rect.top + rect.height / 2]
}

/* Moves a copy of `node` along an arc between two boxes. */
function fly(node, from, to, { duration = 460, lift = 120, spin = 0, delay = 0 } = {}) {
  if (!from.width || !to.width) return
  const [fromX, fromY] = centerOf(from)
  const [toX, toY] = centerOf(to)
  const startScale = Math.min(from.width / to.width, from.height / to.height) || 0.1
  const box = document.createElement("div")
  box.className = "rackFlyer"
  box.style.width = `${to.width}px`
  box.style.height = `${to.height}px`
  box.append(node)
  addToLayer(box, to.left, to.top)
  const frames = Array.from({ length: 25 }, (_, index) => {
    const t = index / 24
    const q = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2
    const x = (fromX - toX) * (1 - q)
    const y = (fromY - toY) * (1 - q) - lift * 4 * t * (1 - t)
    return { transform: `translate(${x}px,${y}px) rotate(${spin * (q - 1)}deg) scale(${startScale + (1 - startScale) * q})` }
  })
  removeAfter(play(box, frames, duration, { delay }), box)
}

function burst(element, { color = "#ccff16", count = 14, reach = 0.75 } = {}) {
  const rect = element?.getBoundingClientRect()
  if (!rect?.width) return
  const [x, y] = centerOf(rect)
  const radius = Math.min(rect.width * reach, 260)
  const ring = document.createElement("i")
  ring.className = "rackRing"
  ring.style.borderColor = color
  addToLayer(ring, x, y)
  removeAfter(play(ring, [{ transform: "scale(.2)", opacity: 1 }, { transform: `scale(${radius / 60})`, opacity: 0 }], 480, { easing: OUT }), ring)
  for (let index = 0; index < count; index += 1) {
    const angle = (360 / count) * index + Math.random() * 14
    const distance = radius * (0.8 + Math.random() * 0.5)
    const bit = document.createElement("i")
    bit.className = "rackSpark"
    bit.style.background = color
    addToLayer(bit, x, y)
    removeAfter(play(bit, [
      { transform: `rotate(${angle}deg) translateX(${radius * 0.25}px) scaleX(1.6)`, opacity: 1 },
      { transform: `rotate(${angle}deg) translateX(${distance}px) scaleX(.1)`, opacity: 0 },
    ], 420 + Math.random() * 220, { easing: OUT }), bit)
  }
}

function land(hit, options, delay = 0) {
  play(hit, [
    { scale: "1.18 .84" }, { scale: ".94 1.07", offset: 0.45 }, { scale: "1" },
  ], 340, { delay, fill: "none", easing: "ease-out" })
  if (!options) return
  if (!delay) burst(hit, options)
  else window.setTimeout(() => { if (hit.isConnected) burst(hit, options) }, delay)
}

/* Turns the rack one face. `step` is 1 or -1. Resolves the finished face. */
export function turnRack(prism, step, onDone) {
  const angle = Number(prism.dataset.angle)
  const from = angle + step * 120
  const animation = play(prism, [
    { rotate: `y ${from}deg` },
    { rotate: `y ${from + step * 10}deg`, offset: 0.14, easing: "cubic-bezier(.5,0,.3,1)" },
    { rotate: `y ${angle - step * 9}deg`, offset: 0.78 },
    { rotate: `y ${angle}deg` },
  ], 820, { easing: "ease-in-out" })
  animation.onfinish = onDone
  return animation
}

export function dropRackItems(list) {
  if (!canAnimateRack()) return
  list?.querySelectorAll(".stickerThumb").forEach((thumb, index) => {
    play(thumb, [{ translate: "0 -60px", opacity: 0 }, { translate: "0 0", opacity: 1 }], 280, {
      delay: Math.min(index, 15) * 22, easing: BACK,
    })
  })
}

/* Swaps the big figure. `previous` is a copy of the one it replaces. */
export function swapFigure({ figure, previous, ghostHost, thumb, sameBody, flashes }) {
  if (!canAnimateRack() || !figure) return
  const hit = figure.querySelector(".rackHit")
  const art = hit?.firstElementChild
  const flight = thumb && art ? thumb.getBoundingClientRect() : null

  if (!sameBody) {
    if (previous && ghostHost) {
      ghostHost.replaceChildren(previous)
      removeAfter(play(previous, [
        { translate: "0 0", opacity: 1 }, { translate: "-86% 5%", opacity: 0 },
      ], 200, { easing: "ease-in", fill: "both" }), previous)
    }
  }
  if (flight?.width && hit) {
    fly(art.cloneNode(true), flight, hit.getBoundingClientRect(), {
      spin: figure.classList.contains("isSkin") ? -300 : -20,
    })
    play(hit, [{ opacity: 0 }, { opacity: 0 }], 450, { fill: "none" })
    land(hit, flashes ? { count: 16 } : null, 450)
  } else {
    land(hit, null, sameBody ? 0 : 380)
  }
  if (sameBody) {
    play(figure.querySelector(".rackBody"), [{ translate: "0 0" }, { translate: "0 1.5%" }, { translate: "0 0" }], 280, { delay: 450 })
  } else {
    play(figure, [{ translate: "-86% 7%" }, { translate: "0 0" }], 440, { delay: 80, easing: "cubic-bezier(.2,1.25,.4,1)" })
  }
}

function stamp(hit, text) {
  const rect = hit?.getBoundingClientRect()
  if (!rect?.width) return
  const node = document.createElement("b")
  node.className = "rackStamp"
  node.textContent = text
  addToLayer(node, rect.left + rect.width / 2, rect.top + rect.height * 0.78)
  removeAfter(play(node, [
    { scale: 3, opacity: 0 }, { scale: 1, opacity: 1, offset: 0.18 }, { scale: 1, opacity: 1, offset: 0.8 }, { scale: 0.9, opacity: 0 },
  ], 1300, { easing: "ease-out" }), node)
}

/* Runs after the server confirms a purchase. */
export function playUnlock({ stage, button, flashes }) {
  if (!canAnimateRack() || !stage) return
  const hit = stage.querySelector(".rackHit")
  const target = button?.getBoundingClientRect()
  const wallet = document.querySelector(".shellResourceCoins")?.getBoundingClientRect()
  if (target?.width && wallet?.width) {
    for (let index = 0; index < 12; index += 1) {
      const coin = document.createElement("img")
      coin.src = "/art/icons/coin.png"
      coin.alt = ""
      const left = target.left + target.width / 2 - 17 + (Math.random() - 0.5) * 60
      const top = target.top + target.height / 2 - 17 + (Math.random() - 0.5) * 40
      fly(coin, wallet, new DOMRect(left, top, 34, 34), {
        duration: 430, delay: index * 32, lift: 40 + Math.random() * 60, spin: 360,
      })
    }
  }
  play(button, [{ scale: ".85" }, { scale: "1" }], 240, { easing: BACK, delay: 430 })
  land(hit, flashes ? { color: "#ffda63", count: 22, reach: 0.9 } : null, 430)
  play(stage.querySelector(".rackPrism"), [
    { translate: PRISM_REST }, { translate: "0 -10px calc(var(--depth) * -1)" }, { translate: PRISM_REST },
  ], 260, { delay: 430 })
  window.setTimeout(() => { if (hit?.isConnected) stamp(hit, "Unlocked") }, 430)
}

/* Runs after the server confirms an equip. */
export function playEquip({ stage, item, flashes }) {
  if (!canAnimateRack() || !stage) return
  const hit = stage.querySelector(".rackHit")
  if (!hit) return
  if (item.type === "button_skin") {
    play(hit, [
      { rotate: "0deg", scale: 1 }, { rotate: "200deg", scale: 1.16 }, { rotate: "360deg", scale: 1 },
    ], 560, { easing: "cubic-bezier(.3,.2,.2,1)" })
  } else {
    play(hit, [{ scale: 1 }, { scale: 1.08 }, { scale: 1 }], 560, { easing: "ease-out" })
  }
  if (flashes) burst(hit, { count: 22 })
  if (item.type !== "profile_image" || !hit.firstElementChild) return
  const avatar = document.querySelector(".shellIdentityButton > :first-child")
  const rect = avatar?.getBoundingClientRect()
  if (!rect?.width) return
  fly(hit.firstElementChild.cloneNode(true), hit.getBoundingClientRect(), rect, { lift: 60 })
  play(avatar, [{ scale: 1 }, { scale: 1.3 }, { scale: 1 }], 280, { delay: 440, easing: BACK })
}
