import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test, vi } from "vitest"

import MovingButton from "../src/components/MovingButton.jsx"
import ClickFeedbackLayer from "../src/features/game/components/ClickFeedbackLayer.jsx"
import PowerupTray from "../src/features/game/components/PowerupTray.jsx"

test("mastery colors follow streaks and never obscure the gold target", () => {
  const props = { skinClass: "skin-mastery", skinImageSrc: "/skins/rewards/prism.webp" }
  const { rerender, container } = render(<MovingButton {...props} />)
  for (const [streak, charge] of [[4, "0"], [5, "5"], [10, "10"], [0, "0"]]) {
    rerender(<MovingButton {...props} streak={streak} />)
    expect(container.querySelector("button").dataset.charge).toBe(charge)
  }
  rerender(<MovingButton {...props} isGold streak={10} />)
  expect(container.querySelector("button").dataset.charge).toBeUndefined()
})

const powerupSlots = [
  {
    id: "time_boost",
    label: "Time +2s",
    slotKey: "1",
    awardEvery: 5,
    effectType: "time_boost",
    charges: 2,
  },
  {
    id: "combo_surge",
    label: "Combo Surge",
    slotKey: "2",
    awardEvery: 10,
    effectType: "combo_surge",
    charges: 0,
    comboSurgeHitsRemaining: 3,
  },
  {
    id: "guard_charge",
    label: "Guard Charge",
    slotKey: "3",
    awardEvery: 15,
    effectType: "guard_charge",
    charges: 0,
    isGuardActive: false,
  },
]

describe("Phase 3 game feedback", () => {
  test("replaces previous hits and milestones instead of covering the next target", () => {
    const { container } = render(
      <ClickFeedbackLayer
        clickFeedbackItems={[
          { id: "hit", x: 10, y: 20, value: "+4", type: "hit comboHit" },
          { id: "guard", x: 30, y: 40, value: "Absorbed", type: "guarded" },
          { id: "break", x: 50, y: 60, value: "Streak broken", type: "streakBreak" },
        ]}
      />
    )

    const readout = container.querySelector(".arenaReadout")
    expect(readout.textContent).toBe("Streak broken")
    expect(readout.getAttribute("aria-hidden")).toBe("true")
    expect(container.querySelector(".clickFeedbackLocus")).toBeNull()
  })

  test("uses native hotbar buttons with click, Space, shortcuts, and disabled semantics", async () => {
    const user = userEvent.setup()
    const onUsePowerup = vi.fn()
    render(
      <PowerupTray
        powerupSlots={powerupSlots}
        streak={3}
        isPlaying
        onUsePowerup={onUsePowerup}
      />
    )

    const readyButton = screen.getByRole("button", { name: /Time \+2s: Ready, 2 charges. Shortcut 1/ })
    const activeButton = screen.getByRole("button", { name: /Combo Surge: 3 hits left/ })
    expect(readyButton.getAttribute("aria-keyshortcuts")).toBe("1")
    expect(activeButton.disabled).toBe(true)
    expect(screen.getByText(/ready — press 1 or tap its slot/i)).not.toBeNull()

    readyButton.focus()
    await user.keyboard(" ")
    await user.click(readyButton)
    expect(onUsePowerup).toHaveBeenNthCalledWith(1, "time_boost")
    expect(onUsePowerup).toHaveBeenNthCalledWith(2, "time_boost")
  })

  test("falls back to the semantic target treatment when a cosmetic image fails", () => {
    const { container } = render(
      <MovingButton
        style={{ width: "80px", height: "80px" }}
        label="Click"
        labelFontSize={12}
        skinClass="skin-default"
        skinImageSrc="/missing-skin.png"
      />
    )

    fireEvent.error(container.querySelector(".targetSkinProbe"))
    expect(screen.getByRole("button", { name: "Precision target" }).classList.contains("imageFallback")).toBe(true)
  })
})

test("does not offer Time Boost in untimed Practice", () => {
  const { container } = render(<PowerupTray powerupSlots={powerupSlots} isPlaying isTimedRound={false} />)
  expect(screen.getByRole("button", { name: /Time \+2s: No timer/ }).disabled).toBe(true)
  expect(container.querySelector(".powerupCoach").textContent).not.toContain("Time +2s ready")
})

test("shows active tray state for Second Wind and Overclock", () => {
  render(
    <PowerupTray
      powerupSlots={[
        { id: "second_wind", label: "Second Wind", slotKey: "1", awardEvery: 10, effectType: "second_wind", charges: 0, isSecondWindActive: true },
        { id: "overclock", label: "Overclock", slotKey: "2", awardEvery: 12, effectType: "overclock", charges: 0 },
      ]}
      isPlaying
      activatedPowerup={{ id: "overclock", label: "Overclock", effectType: "overclock", durationMs: 5000, sequence: 1 }}
    />
  )
  const windButton = screen.getByRole("button", { name: /Second Wind: Wind active/ })
  const overclockButton = screen.getByRole("button", { name: /Overclock: Active/ })
  expect(windButton.classList.contains("active")).toBe(true)
  expect(overclockButton.classList.contains("timedActive")).toBe(true)
})
