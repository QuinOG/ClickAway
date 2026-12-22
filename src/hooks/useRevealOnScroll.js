import { useLayoutEffect } from "react"

// Groups marked data-reveal play their entrance the first time they scroll into
// view. Without this hook (reduced motion, no observer) they are simply visible.
export function useRevealOnScroll(rootRef) {
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || typeof IntersectionObserver !== "function") return undefined
    if (document.documentElement.dataset.motionReduced === "true") return undefined
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined

    const groups = [...root.querySelectorAll("[data-reveal]")]
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.dataset.reveal = "in"
        observer.unobserve(entry.target)
      }
    }, { rootMargin: "0px 0px -14% 0px" })

    for (const group of groups) {
      group.dataset.reveal = "wait"
      observer.observe(group)
    }
    return () => {
      observer.disconnect()
      for (const group of groups) group.dataset.reveal = ""
    }
  }, [rootRef])
}
