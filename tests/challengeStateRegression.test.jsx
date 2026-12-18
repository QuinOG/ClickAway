import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, expect, test, vi } from "vitest"
import ChallengesPage from "../src/pages/ChallengesPage.jsx"
import { fetchChallenges, fetchUserReplays, respondToChallenge, sendChallenge } from "../src/services/clickAwayHttpApiClient.js"

vi.mock("../src/services/clickAwayHttpApiClient.js", () => ({
  fetchChallenges: vi.fn(), fetchUserReplays: vi.fn(), respondToChallenge: vi.fn(), sendChallenge: vi.fn(),
}))

const challenges = [1, 2].map((id) => ({
  id, challengerUserId: id + 10, opponentUserId: 7, challengerUsername: `Rival${id}`,
  opponentUsername: "Viewer", modeId: "normal", replayScore: 100, status: "pending",
}))
const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const show = () => render(<MemoryRouter><ChallengesPage currentUserId={7} currentUsername="Viewer" /></MemoryRouter>)
const pick = (name) => fireEvent.click(within(screen.getByRole("list", { name: "Duels" })).getByRole("button", { name: new RegExp(name) }))
const accept = () => screen.getByRole("button", { name: "Accept" })
const decline = () => screen.getByRole("button", { name: "Decline" })

beforeEach(() => {
  vi.resetAllMocks()
  fetchChallenges.mockResolvedValue({ challenges })
  fetchUserReplays.mockResolvedValue({ replays: [] })
})

test("concurrent responses keep each challenge disabled until its own completion", async () => {
  const first = deferred(), second = deferred()
  respondToChallenge.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  show()
  fireEvent.click(await screen.findByRole("button", { name: "Accept" }))
  pick("Rival2")
  expect(accept().disabled).toBe(false)
  fireEvent.click(accept())
  const assertDisabled = (name, disabled) => {
    pick(name)
    expect(accept().disabled).toBe(disabled)
    expect(decline().disabled).toBe(disabled)
  }
  assertDisabled("Rival1", true)
  assertDisabled("Rival2", true)
  await act(async () => { first.resolve() })
  assertDisabled("Rival1", false)
  assertDisabled("Rival2", true)
  expect(respondToChallenge).toHaveBeenCalledTimes(2)
  await act(async () => { second.resolve() })
  assertDisabled("Rival2", false)
})

test("response errors stay inline with the loaded list and clear on another response", async () => {
  const second = deferred()
  respondToChallenge.mockRejectedValueOnce(new Error("Unable to accept this duel"))
    .mockReturnValueOnce(second.promise)
  show()
  fireEvent.click(await screen.findByRole("button", { name: "Accept" }))
  expect((await screen.findByRole("alert")).textContent).toBe("Unable to accept this duel")
  expect(screen.queryByText("Rival network unavailable")).toBeNull()
  expect(within(screen.getByRole("list", { name: "Duels" })).getAllByRole("listitem")).toHaveLength(2)
  await waitFor(() => expect(accept().disabled).toBe(false))
  pick("Rival2")
  fireEvent.click(accept())
  expect(screen.queryByRole("alert")).toBeNull()
  await act(async () => { second.resolve() })
})

test("filter tabs rove focus and selection and label their inbox panel", async () => {
  show()
  await screen.findAllByRole("button", { name: "Accept" })
  const tabs = screen.getAllByRole("tab")
  const panel = screen.getByRole("tabpanel")
  const assertSelected = (index) => {
    tabs.forEach((tab, i) => {
      expect(tab.tabIndex).toBe(i === index ? 0 : -1)
      expect(tab.getAttribute("aria-selected")).toBe(String(i === index))
      expect(tab.getAttribute("aria-controls")).toBe(panel.id)
    })
    expect(panel.getAttribute("aria-labelledby")).toBe(tabs[index].id)
  }
  assertSelected(0)
  tabs[0].focus()
  const user = userEvent.setup()
  for (const [key, index] of [["{ArrowRight}", 1], ["{End}", 2], ["{ArrowRight}", 0], ["{ArrowLeft}", 2], ["{Home}", 0]]) {
    await user.keyboard(key)
    expect(document.activeElement).toBe(tabs[index])
    assertSelected(index)
  }
})

test("New duel opens a focused modal that Escape closes, returning focus", async () => {
  const user = userEvent.setup()
  show()
  await screen.findByRole("button", { name: "Accept" })
  const opener = screen.getByRole("button", { name: "New duel" })
  await user.click(opener)
  const dialog = screen.getByRole("dialog", { name: "New duel" })
  expect(document.activeElement).toBe(within(dialog).getByRole("textbox", { name: "Rival" }))
  await user.keyboard("{Escape}")
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(document.activeElement).toBe(opener)
})

test("composer validates self-challenges and clears errors when edited", async () => {
  const user = userEvent.setup()
  fetchUserReplays.mockResolvedValue({ replays: [{ id: 55, modeId: "normal", score: 300 }] })
  show()
  await screen.findByRole("button", { name: "Accept" })
  await user.click(screen.getByRole("button", { name: "New duel" }))
  const dialog = screen.getByRole("dialog", { name: "New duel" })
  const input = within(dialog).getByRole("textbox", { name: "Rival" })

  await user.type(input, "Viewer")
  await user.click(within(dialog).getByRole("radio", { name: /300/ }))
  await user.click(within(dialog).getByRole("button", { name: "Send duel" }))
  expect(within(dialog).getByRole("alert").textContent).toBe("You cannot challenge yourself.")
  expect(sendChallenge).not.toHaveBeenCalled()

  await user.clear(input)
  await user.type(input, "Kestrel")
  expect(within(dialog).queryByRole("alert")).toBeNull()
})

test("missing ghost replay shows an inline error instead of crashing Race Ghost", async () => {
  const user = userEvent.setup()
  fetchChallenges.mockResolvedValue({ challenges: [
    { id: 9, challengerUserId: 11, opponentUserId: 7, challengerUsername: "Rival1", opponentUsername: "Viewer", modeId: "normal", replayScore: 100, status: "accepted", replayId: null },
  ] })
  show()
  await user.click(await screen.findByRole("button", { name: "Race Ghost" }))
  expect(screen.getByRole("alert").textContent).toContain("missing its ghost replay")
})
