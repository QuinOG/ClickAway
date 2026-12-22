import { useEffect, useRef } from "react"

// Publishes the pointer position as --px / --py (-1 to 1) so scene layers can
// shift by different amounts. Only decorative layers may read these values.
export function usePointerDepth() {
  const sceneRef = useRef(null)

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene || typeof window.matchMedia !== "function") return undefined
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return undefined
    let frame = 0

    function handleMove(event) {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (document.documentElement.dataset.motionReduced === "true") return
        const bounds = scene.getBoundingClientRect()
        const y = (event.clientY - bounds.top) / Math.min(bounds.height, window.innerHeight)
        scene.style.setProperty("--px", ((event.clientX - bounds.left) / bounds.width * 2 - 1).toFixed(3))
        scene.style.setProperty("--py", Math.max(-1, Math.min(1, y * 2 - 1)).toFixed(3))
      })
    }

    scene.addEventListener("pointermove", handleMove, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      scene.removeEventListener("pointermove", handleMove)
    }
  }, [])

  return sceneRef
}
