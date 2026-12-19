import { useRef } from "react"
import ClickAwayBrand from "../ClickAwayBrand.jsx"

import "../../styles/supporting/auth-stub.css"

const CARD_ART = ["/art/portraits/hood.png", "/art/portraits/knight.png"]

function prefersReducedMotion() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/*
 * Collector stub auth layout: stadium backdrop, two foil collector cards
 * (hood and knight), the ClickAway wordmark, and a cream ticket that holds the
 * form. The ticket ends in a foil stub that prints the username as it is typed.
 * Moving the pointer slides the foil and sheen across the scene through --x.
 */
export default function AuthArenaArrival({ mode = "login", name = "", children }) {
  const isSignup = mode === "signup"
  const stageRef = useRef(null)
  const stubName = name.trim() || "ARENA PASS"

  function handlePointerMove(event) {
    const stage = stageRef.current
    if (!stage || prefersReducedMotion()) return
    const bounds = stage.getBoundingClientRect()
    if (!bounds.width) return
    const x = ((event.clientX - bounds.left) / bounds.width) * 100
    stage.style.setProperty("--x", `${x.toFixed(1)}%`)
  }

  function handlePointerLeave() {
    stageRef.current?.style.removeProperty("--x")
  }

  return (
    <section
      ref={stageRef}
      className="authStub"
      data-mode={isSignup ? "signup" : "login"}
      aria-labelledby="auth-page-title"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="authStubScene" aria-hidden="true">
        {CARD_ART.map((src) => (
          <div className="authStubCard" key={src}>
            <div className="authStubFace">
              <span className="authStubDots" />
              <b>★</b>
              <img src={src} alt="" width="512" height="512" decoding="async" />
            </div>
          </div>
        ))}
      </div>

      <div className="authStubBrand" aria-hidden="true"><ClickAwayBrand /></div>
      <i className="authStubGlint authStubGlintOne" aria-hidden="true" />
      <i className="authStubGlint authStubGlintTwo" aria-hidden="true" />
      <i className="authStubGlint authStubGlintThree" aria-hidden="true" />

      <div className="authStubTicket">
        <h1 className="authStubTitle" id="auth-page-title">
          {isSignup ? "Get your pass" : "Welcome back"}
        </h1>

        {children}

        <footer className="authStubFooter" aria-hidden="true">
          <span>★</span>
          <output>{stubName}</output>
          <i />
        </footer>
      </div>
    </section>
  )
}
