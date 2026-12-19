import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import { beforeEach, describe, expect, test, vi } from "vitest"

import ChallengesPage from "../src/pages/ChallengesPage.jsx"
import LeaderboardPage from "../src/pages/LeaderboardPage.jsx"
import {
  fetchChallenges,
  fetchLeaderboard,
  fetchUserReplays,
  sendChallenge,
} from "../src/services/clickAwayHttpApiClient.js"

vi.mock("../src/services/clickAwayHttpApiClient.js", () => ({
  fetchLeaderboard: vi.fn(),
  fetchChallenges: vi.fn(),
  fetchUserReplays: vi.fn(),
  respondToChallenge: vi.fn(),
  sendChallenge: vi.fn(),
}))

const ladderRow = (rank, userId, username, mmr) => ({
  rank, userId, username, mmr, levelXp: 4000, bestScore: 900, bestStreak: 20, accuracyPercent: 90, bestReactionMs: 200,
})

const replays = [{ id: 41, modeId: "hard", score: 880 }]

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location-probe">{`${location.pathname}${location.search}`}</div>
}

function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <Routes>
        <Route path="/leaderboard" element={<LeaderboardPage isAuthed currentUserId={7} currentUsername="Vector" />} />
        <Route path="/challenges" element={<ChallengesPage currentUserId={7} currentUsername="Vector" />} />
        <Route path="/game" element={<div>Game route</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

const rivalInput = () => screen.getByRole("textbox", { name: "Rival" })
const openComposer = async () => userEvent.click(await screen.findByRole("button", { name: "New duel" }))

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  fetchLeaderboard.mockResolvedValue({
    rows: [ladderRow(3, 9, "Kestrel", 840), ladderRow(4, 7, "Vector", 764), ladderRow(5, 18, "Prism", 720)],
    page: 1, totalPages: 1, totalCount: 3, selfRank: 4,
  })
  fetchChallenges.mockResolvedValue({ challenges: [] })
  fetchUserReplays.mockResolvedValue({ replays })
  sendChallenge.mockResolvedValue({ challenge: { id: 1 } })
})

describe("Challenge a Ladder player", () => {
  test("equipped portraits follow a rival from the podium and list into comparison", async () => {
    fetchLeaderboard.mockResolvedValueOnce({ rows: [
      { ...ladderRow(1, 9, "Rival", 900), equippedProfileImageId: "profile_cat" },
      { ...ladderRow(2, 8, "Pilot", 800), equippedProfileImageId: "profile_pilot_hood" },
    ], page: 1, totalPages: 1, totalCount: 2 })
    const { container } = renderApp("/leaderboard")
    const ladder = await screen.findByRole("list", { name: /Ladder sorted by/ })
    expect(container.querySelector(".ladderMixPodiumPortrait").src).toContain("/art/portraits/hood.png")
    const rival = within(ladder).getByRole("button", { name: "Compare with Rival" })
    expect(rival.querySelector("img").src).toContain("/skins/rewards/cat.webp")
    await userEvent.click(rival)
    expect(container.querySelector(".ladderMixPairSide.isRival img").src).toContain("/skins/rewards/cat.webp")
  })

  test("other players' rows have a named challenge control; your own row does not", async () => {
    renderApp("/leaderboard")
    const ladder = await screen.findByRole("list", { name: /Ladder sorted by/ })
    expect(within(ladder).getByRole("link", { name: "Set up a ghost duel with Kestrel" })).toBeTruthy()
    expect(within(ladder).getByRole("link", { name: "Set up a ghost duel with Prism" })).toBeTruthy()
    expect(within(ladder).queryByRole("link", { name: /Vector/ })).toBeNull()
  })

  test("the challenge control opens Duels with the rival filled in, and the duel goes to them", async () => {
    const user = userEvent.setup()
    renderApp("/leaderboard")
    await user.click(await screen.findByRole("link", { name: "Set up a ghost duel with Kestrel" }))
    await waitFor(() => expect(rivalInput().value).toBe("Kestrel"))
    expect(screen.getByText("Rival set to Kestrel. Choose a replay or change the rival.")).toBeTruthy()
    await waitFor(() => expect(document.activeElement?.className).toBe("duelLadderRivalNote"))

    await user.click(await screen.findByRole("radio", { name: /880/ }))
    await user.click(screen.getByRole("button", { name: /Send duel/ }))
    await waitFor(() => expect(sendChallenge).toHaveBeenCalledWith(expect.objectContaining({ opponentUsername: "Kestrel", replayId: 41 })))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(await screen.findByText(/Duel transmitted to Kestrel/)).toBeTruthy()
    expect(screen.getByRole("tab", { name: "Sent" }).getAttribute("aria-selected")).toBe("true")
  })

  test("a selected Ladder rival can be compared, dismissed, and challenged from the comparison", async () => {
    const user = userEvent.setup()
    renderApp("/leaderboard")

    const ladder = await screen.findByRole("list", { name: /Ladder sorted by/ })
    // Rival selection is an accessible control. The existing direct challenge
    // link remains separate and is deliberately not used for this flow.
    await user.click(within(ladder).getByRole("button", { name: /Kestrel/ }))

    await screen.findByRole("button", { name: /Set up ghost duel vs Kestrel/i })
    expect(screen.getByText("Opens Duels to pick a replay to send.")).toBeTruthy()
    const closeComparison = screen.getByRole("button", { name: /close.*comparison|close/i })
    await user.click(closeComparison)
    expect(screen.queryByRole("button", { name: /Set up ghost duel vs Kestrel/i })).toBeNull()

    await user.click(within(ladder).getByRole("button", { name: /Kestrel/ }))
    await user.click(await screen.findByRole("button", { name: /Set up ghost duel vs Kestrel/i }))
    await waitFor(() => expect(rivalInput().value).toBe("Kestrel"))
  })

  test("the pre-filled rival can be changed before sending", async () => {
    const user = userEvent.setup()
    renderApp("/challenges?rival=Kestrel")
    await waitFor(() => expect(rivalInput().value).toBe("Kestrel"))
    await user.clear(rivalInput())
    await user.type(rivalInput(), "Prism")
    expect(rivalInput().value).toBe("Prism")
  })

  test("a rival still fills in when the player has no runs yet", async () => {
    fetchUserReplays.mockResolvedValue({ replays: [] })
    renderApp("/challenges?rival=Kestrel")
    await waitFor(() => expect(rivalInput().value).toBe("Kestrel"))
    expect(await screen.findByRole("button", { name: /Record a run/ })).toBeTruthy()
  })

  test.each([
    ["your own name", "Vector"],
    ["an empty name", "%20%20"],
    ["an over-long name", "x".repeat(40)],
  ])("arriving with %s does not fill the rival", async (_label, rival) => {
    renderApp(`/challenges?rival=${rival}`)
    await waitFor(() => expect(fetchUserReplays).toHaveBeenCalled())
    expect(screen.queryByRole("dialog")).toBeNull()
    await openComposer()
    expect(rivalInput().value).toBe("")
    expect(screen.queryByText(/Rival set to/)).toBeNull()
  })
})


describe("Independent Duels page states", () => {
  test("private runs cannot be selected for a duel", async () => {
    fetchUserReplays.mockResolvedValue({ replays: [
      { id: 40, modeId: "normal", score: 777, visibility: "private" },
      { ...replays[0], visibility: "public" },
    ] })
    renderApp("/challenges")
    await openComposer()
    expect(await screen.findByRole("radio", { name: /880/ })).toBeTruthy()
    expect(screen.queryByRole("radio", { name: /777/ })).toBeNull()
  })

  test("an unavailable replay list leaves incoming challenges actionable", async () => {
    fetchChallenges.mockResolvedValue({ challenges: [{
      id: 1, challengerUserId: 9, challengerUsername: "Kestrel",
      opponentUserId: 7, status: "pending", modeId: "normal", replayScore: 8,
    }] })
    fetchUserReplays.mockRejectedValue(new Error("Runs unavailable"))
    renderApp("/challenges")
    expect(await screen.findByRole("button", { name: "Accept" })).toBeTruthy()
    await openComposer()
    expect(screen.getByText("Runs unavailable")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Record a run/ })).toBeNull()
    fetchUserReplays.mockResolvedValue({ replays })
    await userEvent.click(screen.getByRole("button", { name: "Retry runs" }))
    expect(await screen.findByRole("radio", { name: /880/ })).toBeTruthy()
  })

  test("an unavailable inbox leaves recorded runs available to send", async () => {
    fetchChallenges.mockRejectedValue(new Error("Inbox unavailable"))
    renderApp("/challenges")
    expect(await screen.findByText("Inbox unavailable")).toBeTruthy()
    await openComposer()
    expect(screen.getByRole("radio", { name: /880/ })).toBeTruthy()
  })

  test("Record a run preserves rival and message in sessionStorage and resumeDuel=1 restores and consumes them", async () => {
    const user = userEvent.setup()
    fetchUserReplays.mockResolvedValue({ replays: [] })
    const firstMount = renderApp("/challenges?rival=Kestrel")
    await waitFor(() => expect(rivalInput().value).toBe("Kestrel"))
    await user.selectOptions(screen.getByRole("combobox", { name: "Message" }), "Beat my score!")
    await user.click(await screen.findByRole("button", { name: /Record a run/ }))

    expect(screen.getByTestId("location-probe").textContent).toBe("/game?recordDuel=1")
    expect(JSON.parse(sessionStorage.getItem("clickaway.duel-composer-draft"))).toEqual({
      opponentUsername: "Kestrel",
      message: "Beat my score!",
      owner: "7",
    })
    firstMount.unmount()

    fetchUserReplays.mockResolvedValue({ replays })
    renderApp("/challenges?resumeDuel=1")
    await waitFor(() => expect(rivalInput().value).toBe("Kestrel"))
    expect(screen.getByRole("combobox", { name: "Message" }).value).toBe("Beat my score!")
    expect(sessionStorage.getItem("clickaway.duel-composer-draft")).toBeNull()
    expect(screen.getByTestId("location-probe").textContent).toBe("/challenges")
  })

  test("resuming a draft after switching accounts never exposes the previous player's message", async () => {
    sessionStorage.setItem("clickaway.duel-composer-draft", JSON.stringify({
      owner: "8", opponentUsername: "Kestrel", message: "Private draft",
    }))
    renderApp("/challenges?resumeDuel=1")
    await screen.findByRole("dialog", { name: "New duel" })
    expect(rivalInput().value).toBe("")
    expect(screen.getByRole("combobox", { name: "Message" }).value).toBe("")
  })

  test("resumeDuel=1 without a saved draft still opens the composer and clears the query param", async () => {
    renderApp("/challenges?resumeDuel=1")
    await waitFor(() => expect(screen.getByRole("dialog", { name: "New duel" })).toBeTruthy())
    expect(rivalInput().value).toBe("")
    expect(screen.getByTestId("location-probe").textContent).toBe("/challenges")
  })
})
