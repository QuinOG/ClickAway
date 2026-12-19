import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, test, vi } from "vitest"

import { FeedbackPreferencesProvider } from "../src/app/FeedbackPreferencesContext.jsx"
import { TRAINING_DRILLS } from "../src/constants/drillConfig.js"
import { DIFFICULTIES } from "../src/constants/gameModesConfig.js"
import { ReadyOverlay } from "../src/features/game/components/roundOverlays/ReadyOverlay.jsx"
import {
  buildDefaultRankedState,
  buildRankedPreflight,
  getRankProgress,
  PLACEMENT_MATCH_COUNT,
} from "../src/utils/rankUtils.js"

function renderLobby(overrides = {}) {
  const props = {
    modes: DIFFICULTIES,
    selectedModeId: "normal",
    onSelectMode: vi.fn(),
    onStart: vi.fn(),
    activeLoadoutName: "Tempo Control",
    playerBestScore: 42,
    ...overrides,
  }

  const view = render(
    <MemoryRouter>
      <FeedbackPreferencesProvider>
        <ReadyOverlay {...props} />
      </FeedbackPreferencesProvider>
    </MemoryRouter>
  )

  return { ...props, unmount: view.unmount }
}

describe("Arena lobby", () => {
  test("leaves an open profile preview focused when the lobby finishes loading", () => {
    render(<button aria-haspopup="dialog" aria-expanded="true">Preview</button>)
    const preview = screen.getByRole("button", { name: "Preview" })
    preview.focus()
    renderLobby()
    expect(document.activeElement).toBe(preview)
  })

  test("wraps Shift+Tab from the initial lobby focus", () => {
    renderLobby()
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Enter the arena" }).closest("section"))
    const lastControl = screen.getByRole("button", { name: "Start Casual" })
    fireEvent.keyDown(document.activeElement, { key: "Tab", shiftKey: true })
    expect(document.activeElement).toBe(lastControl)
  })

  test("shows an actual zero best score without invalid chart percentages", () => {
    renderLobby({ recentRounds: [{ modeId: "normal", score: 0 }] })
    const record = screen.getByLabelText("Casual record")
    expect(within(record).getByText("Best").nextElementSibling.textContent).toBe("0")
    expect(record.querySelector(".lobbyModeRecordAvg").style.bottom).toBe("0%")
    expect(record.querySelector(".lobbyModeRecordChart b.isBest")).not.toBeNull()
  })

  test("shows all modes and starts a directly selected mode", async () => {
    const user = userEvent.setup()
    const props = renderLobby()

    const modeRail = screen.getByLabelText("Choose a game mode")
    expect(within(modeRail).getByRole("button", { name: "Select Practice" })).not.toBeNull()
    expect(within(modeRail).getByRole("button", { name: "Select Casual" })).not.toBeNull()
    expect(within(modeRail).getByRole("button", { name: "Select Ranked" })).not.toBeNull()
    expect(within(modeRail).getByText("Earn coins and XP. Rank stays put.")).not.toBeNull()
    expect(screen.getByText("Tempo Control")).not.toBeNull()

    await user.click(within(modeRail).getByRole("button", { name: "Select Ranked" }))
    expect(props.onSelectMode).toHaveBeenCalledWith("hard")
    expect(screen.getAllByText("rank at stake", { exact: false }).length).toBeGreaterThan(0)

    await user.click(screen.getByRole("button", { name: "Start Ranked" }))
    expect(props.onStart).toHaveBeenCalledWith("hard")
  })

  test("lists modes in showcase order with each mode's timer and miss rule", async () => {
    renderLobby()

    const modeRail = screen.getByLabelText("Choose a game mode")
    const picks = within(modeRail).getAllByRole("button")
    expect(picks.map((pick) => pick.getAttribute("aria-label"))).toEqual(["Select Casual", "Select Ranked", "Select Practice"])

    expect(within(picks[0]).getByText("30 sec · −1 pt / miss")).not.toBeNull()
    expect(within(picks[1]).getByText("15 sec (+4s max) · −2 pt / miss")).not.toBeNull()
    expect(within(picks[2]).getByText("Untimed · Drills")).not.toBeNull()
    expect(within(picks[1]).getByText("Play for rank, coins and XP.")).not.toBeNull()
    expect(picks[1].getAttribute("aria-describedby")).toBe("lobby-mode-summary-hard")
    expect(document.getElementById("lobby-mode-summary-hard").textContent).toContain("15s base, up to 4s extra. -2 score. Aggressive target pressure")

    DIFFICULTIES.forEach((mode) => expect(screen.queryByText(mode.description)).toBeNull())
  })

  test("supports arrow selection and Enter from the focused lobby", () => {
    const props = renderLobby()
    const lobby = screen.getByRole("heading", { name: "Enter the arena" }).closest("section")

    lobby.focus()
    fireEvent.keyDown(lobby, { key: "ArrowRight" })
    expect(props.onSelectMode).toHaveBeenCalledWith("hard")

    fireEvent.keyDown(lobby, { key: "Enter" })
    expect(props.onStart).toHaveBeenCalledWith("hard")
  })

  test("keeps drills in the Practice drawer and preserves drill selection", async () => {
    const user = userEvent.setup()
    const onSelectDrill = vi.fn()
    renderLobby({
      selectedModeId: "easy",
      showTrainingSuite: true,
      trainingDrills: TRAINING_DRILLS,
      onSelectDrill,
    })

    expect(screen.queryByRole("button", { name: /Accuracy Shooter/i })).toBeNull()
    await user.click(screen.getByRole("button", { name: /Free Practice selected/i }))
    await user.click(screen.getByRole("button", { name: /Accuracy Shooter/i }))

    expect(onSelectDrill).toHaveBeenCalledWith("accuracy_shooter")
  })

  test("shows protected Ranked stakes and launches a recommended warm-up", async () => {
    const user = userEvent.setup()
    const onStartRankedWarmup = vi.fn()
    const rankProgress = getRankProgress(385)
    const rankedState = {
      ...buildDefaultRankedState(),
      placementMatchesPlayed: PLACEMENT_MATCH_COUNT,
      demotionProtectionRounds: 2,
    }

    renderLobby({
      selectedModeId: "hard",
      rankProgress,
      rankedPreflight: buildRankedPreflight({ rankProgress, rankedState }),
      warmupSuggestion: {
        id: "accuracy_shooter",
        label: "Accuracy Shooter",
        description: "Slow down and land clean hits.",
      },
      onStartRankedWarmup,
    })

    expect(screen.getByText("Division protected")).not.toBeNull()
    expect(screen.getByText(/2 matches of demotion protection remain/i)).not.toBeNull()
    expect(screen.getByText(/No fixed change is guaranteed/i)).not.toBeNull()

    await user.click(screen.getByRole("button", { name: "Warm up in Practice" }))
    expect(onStartRankedWarmup).toHaveBeenCalledOnce()
  })
})


test.each(["round start", "route navigation"])("does not restore navbar focus after %s", (reason) => {
  const trigger = document.createElement("button")
  document.body.append(trigger)
  trigger.focus()
  const focus = vi.spyOn(trigger, "focus")
  const props = renderLobby()
  if (reason === "round start") fireEvent.click(screen.getByRole("button", { name: "Start Casual" }))
  props.unmount()
  expect(focus).not.toHaveBeenCalled()
  trigger.remove()
})

test("restores the prior focus when explicitly closed with Escape", () => {
  const trigger = document.createElement("button")
  document.body.append(trigger)
  trigger.focus()
  const onClose = vi.fn()
  const props = renderLobby({ onClose })
  fireEvent.keyDown(document.activeElement, { key: "Escape" })
  expect(onClose).toHaveBeenCalledOnce()
  props.unmount()
  expect(document.activeElement).toBe(trigger)
  trigger.remove()
})

test("Tab wraps through summaries and skips controls in closed details", () => {
  renderLobby()
  const lobby = document.activeElement
  const first = screen.getByRole("button", { name: "Select Casual" })
  const details = document.createElement("details")
  details.innerHTML = '<summary>More options</summary><button>Hidden action</button>'
  lobby.append(details)
  fireEvent.keyDown(lobby, { key: "Tab", shiftKey: true })
  expect(document.activeElement).toBe(details.querySelector("summary"))
  fireEvent.keyDown(document.activeElement, { key: "Tab" })
  expect(document.activeElement).toBe(first)
  details.open = true
  fireEvent.keyDown(first, { key: "Tab", shiftKey: true })
  expect(document.activeElement).toBe(details.querySelector("button"))
})
