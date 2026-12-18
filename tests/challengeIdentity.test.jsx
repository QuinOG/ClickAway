import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { expect, test, vi } from "vitest"
import ChallengesPage from "../src/pages/ChallengesPage.jsx"
import { fetchChallenges, fetchUserReplays } from "../src/services/clickAwayHttpApiClient.js"
vi.mock("../src/services/clickAwayHttpApiClient.js", () => ({ fetchChallenges: vi.fn(), fetchUserReplays: vi.fn(), respondToChallenge: vi.fn(), sendChallenge: vi.fn() }))

const rows = () => within(screen.getByRole("list", { name: "Duels" })).getAllByRole("button")
const hero = () => document.getElementById("duel-hero")

test("string viewer IDs orient numeric incoming, sent and completed duels", async () => {
  const user = userEvent.setup()
  const base = { challengerUserId: 8, opponentUserId: 7, challengerUsername: "Rival", opponentUsername: "Viewer", modeId: "normal", replayScore: 100 }
  fetchChallenges.mockResolvedValue({ challenges: [
    { ...base, id: 1, status: "pending" },
    { ...base, id: 2, status: "accepted" },
    { ...base, id: 3, status: "completed", opponentReplayScore: 200, challengerWon: false },
    { ...base, id: 4, status: "completed", challengerUserId: 7, opponentUserId: 8, challengerUsername: "Viewer", opponentUsername: "SentRival", opponentReplayScore: 200, challengerWon: false },
  ] })
  fetchUserReplays.mockResolvedValue({ replays: [] })
  render(<MemoryRouter><ChallengesPage currentUserId=" 7 " currentUsername="Viewer" /></MemoryRouter>)

  // The first duel is picked: an incoming challenge to answer.
  expect(await screen.findByRole("button", { name: "Accept" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Decline" })).toBeTruthy()
  expect(rows()[0].getAttribute("aria-pressed")).toBe("true")

  await user.click(rows()[1])
  expect(within(hero()).getByRole("button", { name: "Race Ghost" })).toBeTruthy()
  expect(within(hero()).getByText("You get one race. Leaving counts as a loss. You win ties.")).toBeTruthy()

  expect(within(rows()[2]).getByText("200 : 100")).toBeTruthy()
  expect(within(rows()[2]).getByText("Won")).toBeTruthy()
  expect(within(rows()[3]).getByText("100 : 200")).toBeTruthy()
  expect(within(rows()[3]).getByText("Lost")).toBeTruthy()
  await user.click(rows()[3])
  expect(within(hero()).getByText("You lost by 100 points.")).toBeTruthy()

  await user.click(screen.getByRole("tab", { name: /Incoming.*1/ }))
  expect(rows()).toHaveLength(3)
  await user.click(screen.getByRole("tab", { name: "Sent" }))
  expect(rows()).toHaveLength(1)
  expect(within(hero()).getByRole("heading", { name: "SentRival" })).toBeTruthy()
})

test("a rival's row portrait and poster come from the same art", async () => {
  fetchChallenges.mockResolvedValue({ challenges: [
    { id: 1, challengerUserId: 8, opponentUserId: 7, challengerUsername: "PixelRook", opponentUsername: "Viewer", modeId: "hard", replayScore: 264, status: "pending" },
    { id: 2, challengerUserId: 9, opponentUserId: 7, challengerUsername: "Orbit", opponentUsername: "Viewer", modeId: "hard", replayScore: 315, status: "pending" },
    { id: 3, challengerUserId: 10, opponentUserId: 7, challengerUsername: "Vector", opponentUsername: "Viewer", modeId: "hard", replayScore: 241, status: "pending" },
  ] })
  fetchUserReplays.mockResolvedValue({ replays: [] })
  render(<MemoryRouter><ChallengesPage currentUserId={7} currentUsername="Viewer" /></MemoryRouter>)
  await screen.findByRole("button", { name: "Accept" })
  expect(rows()[0].querySelector("img").getAttribute("src")).toBe("/skins/racoon.png")
  expect(hero().querySelector(".duelHeroPaint").style.getPropertyValue("--art")).toContain("/art/duels/rook.webp")
  await userEvent.click(rows()[1])
  expect(rows()[1].querySelector("img").getAttribute("src")).toBe("/art/portraits/goggles.png")
  expect(hero().querySelector(".duelHeroPaint").style.getPropertyValue("--art")).toContain("/art/shop/melon-poster.webp")
  await userEvent.click(rows()[2])
  expect(rows()[2].querySelector("img").getAttribute("src")).toBe("/art/portraits/headset.png")
  expect(hero().querySelector(".duelHeroPaint").style.getPropertyValue("--art")).toContain("/art/shop/cd-poster.webp")
})

test("multiple duels with the same rival distinguish each entry in the roster and hero", async () => {
  const user = userEvent.setup()
  const now = new Date().toISOString()
  fetchChallenges.mockResolvedValue({ challenges: [
    { id: 10, challengerUserId: 9, opponentUserId: 7, challengerUsername: "Kestrel", opponentUsername: "Viewer", modeId: "hard", replayScore: 420, status: "pending", createdAt: now },
    { id: 11, challengerUserId: 7, opponentUserId: 9, challengerUsername: "Viewer", opponentUsername: "Kestrel", modeId: "hard", replayScore: 510, status: "completed", opponentReplayScore: 480, challengerWon: true, createdAt: now },
  ] })
  fetchUserReplays.mockResolvedValue({ replays: [] })
  render(<MemoryRouter><ChallengesPage currentUserId={7} currentUsername="Viewer" /></MemoryRouter>)

  await screen.findByRole("button", { name: "Accept" })
  expect(within(rows()[0]).getByText(/#10/)).toBeTruthy()
  expect(within(rows()[1]).getByText(/Sent · #11/)).toBeTruthy()
  expect(within(hero()).getByText(/Incoming duel #10/)).toBeTruthy()

  await user.click(rows()[1])
  expect(within(hero()).getByText(/Sent duel #11/)).toBeTruthy()
  expect(hero().querySelector(".duelHeroFlag").textContent).toContain("#11")
})
