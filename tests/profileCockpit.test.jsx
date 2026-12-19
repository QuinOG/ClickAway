import { fireEvent, render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, test, vi } from "vitest"

import ProfilePage from "../src/pages/ProfilePage.jsx"

const lifetimeStats = {
  totalRounds: 24,
  rankedRounds: 8,
  totalHits: 180,
  totalMisses: 20,
  bestSingleScore: 860,
  bestStreak: 14,
  reactionRounds: 8,
  totalReactionMs: 2480,
  bestReactionMs: 244,
}

const roundHistory = [
  { playedAtIso: new Date().toISOString(), progressionMode: "ranked", score: 810, rankDelta: 14 },
  { playedAtIso: new Date().toISOString(), progressionMode: "ranked", score: 720, rankDelta: -5 },
  { playedAtIso: new Date().toISOString(), progressionMode: "casual", score: 690, rankDelta: 0 },
]

function renderProfile() {
  return render(
    <ProfilePage
      onLogout={vi.fn()}
      playerName="vector"
      coins={740}
      levelProgress={{ level: 12, progressPercent: 64, xpToNextLevel: 360 }}
      rankProgress={{
        tierLabel: "Gold II",
        rr: 64,
        rrMax: 100,
        mmrToNextTier: 36,
        nextTierLabel: "Gold I",
      }}
      roundHistory={roundHistory}
      lifetimeStats={lifetimeStats}
      loadoutStats={[{
        loadoutId: "tempo",
        loadoutName: "Tempo Control",
        totalRounds: 18,
        totalHits: 144,
        totalMisses: 16,
        bestScore: 820,
      }]}
      achievementStats={{
        level: 12,
        currentCoins: 740,
        totalRounds: 24,
        rankedRounds: 8,
        bestStreak: 14,
        totalCoinsEarned: 2100,
        cleanRounds: 3,
        bestSingleRoundAccuracy: 96,
        bestRankedStreak: 10,
        bestSingleScore: 860,
        maxConsecutiveRankedWins: 4,
      }}
    />
  )
}

describe("Player identity cockpit", () => {
  test("shows identity, progression, stats, form, build, and round medals in one composition", () => {
    renderProfile()

    expect(screen.getByRole("heading", { name: "Vector" })).not.toBeNull()
    expect(screen.getByLabelText("Gold II rank, level 12")).not.toBeNull()
    expect(screen.getByRole("heading", { name: "Last 3 rounds" })).not.toBeNull()
    expect(screen.getByRole("heading", { name: "Tempo Control" })).not.toBeNull()
    expect(screen.getByText("Avg reaction")).not.toBeNull()
    expect(screen.getByText("Top loadout")).not.toBeNull()

    const medals = screen.getByRole("region", { name: "Round medals" })
    expect(within(medals).getByText("24 / 50 rounds")).not.toBeNull()
    expect(within(medals).getByRole("progressbar", { name: "Endurance Grind progress" }).getAttribute("aria-valuenow")).toBe("48")
  })

  test("keeps the achievement constellation browsable below the cockpit", () => {
    renderProfile()

    expect(screen.getByRole("heading", { name: "Achievement constellation" })).not.toBeNull()
    expect(screen.getByRole("tablist", { name: "Achievement categories" })).not.toBeNull()
    expect(screen.getByRole("heading", { name: "First Round" })).not.toBeNull()
    expect(screen.queryByRole("link", { name: "View milestones" })).toBeNull()
  })
})


test("achievement category tabs support roving keyboard selection", () => {
  renderProfile()
  const rounds = screen.getByRole("tab", { name: "Rounds" })
  const level = screen.getByRole("tab", { name: "Level" })
  const master = screen.getByRole("tab", { name: "Master" })
  rounds.focus()
  fireEvent.keyDown(rounds, { key: "ArrowRight" })
  expect(document.activeElement).toBe(level)
  expect(level.getAttribute("aria-selected")).toBe("true")
  expect(rounds.tabIndex).toBe(-1)
  fireEvent.keyDown(level, { key: "End" })
  expect(document.activeElement).toBe(master)
  fireEvent.keyDown(master, { key: "ArrowRight" })
  expect(document.activeElement).toBe(rounds)
  fireEvent.keyDown(rounds, { key: "ArrowLeft" })
  expect(document.activeElement).toBe(master)
  fireEvent.keyDown(master, { key: "Home" })
  expect(document.activeElement).toBe(rounds)
})

test("Profile displays zero reaction measurements and keeps missing reactions empty", () => {
  const { container, rerender } = render(<ProfilePage lifetimeStats={{ reactionRounds: 1, totalReactionMs: 0, bestReactionMs: 0 }} />)
  const reaction = () => [...container.querySelectorAll(".profileAttribute")].find((row) => row.textContent.includes("Avg reaction"))
  expect(reaction().querySelector(".profileAttributeValue").textContent).toBe("0 ms")
  rerender(<ProfilePage lifetimeStats={{}} />)
  expect(reaction().querySelector(".profileAttributeValue").textContent).toBe("\u2014")
})

test("Profile recent form distinguishes placement points from RR", () => {
  const { container } = render(<ProfilePage roundHistory={[
    { progressionMode: "ranked", rankResultKind: "placement", rankDelta: 50, score: 100 },
    { progressionMode: "ranked", rankResultKind: "rr", rankDelta: 12, score: 120 },
  ]} />)
  expect(screen.getByText("+50 placement points")).not.toBeNull()
  expect(screen.getByText("+12 RR")).not.toBeNull()
  expect(container.querySelector('[title="100 score, +50 placement points"]')).not.toBeNull()
})

test("Profile recent form shows the seven real scores and their mode labels", () => {
  const rounds = [
    { score: 880, progressionMode: "non_ranked" },
    { score: 770, progressionMode: "ranked" },
    { score: 660, progressionMode: "practice" },
    { score: 550, progressionMode: "non_ranked" },
    { score: 440, progressionMode: "ranked" },
    { score: 330, progressionMode: "practice" },
    { score: 220, progressionMode: "ranked" },
    { score: 110, progressionMode: "non_ranked" },
  ]
  render(<ProfilePage roundHistory={rounds} />)

  expect(screen.getByRole("heading", { name: "Last 7 rounds" })).not.toBeNull()
  const recentScores = screen.getByRole("list", { name: "Average recent score 550" })
  const receipts = within(recentScores).getAllByRole("listitem")
  expect(receipts).toHaveLength(7)
  expect(receipts.map((receipt) => within(receipt).getByText(/^(Ranked|Practice|Casual)$/).textContent)).toEqual([
    "Ranked", "Practice", "Ranked", "Casual", "Practice", "Ranked", "Casual",
  ])
  expect(receipts.map((receipt) => within(receipt).getByText(/^(220|330|440|550|660|770|880)$/).textContent)).toEqual([
    "220", "330", "440", "550", "660", "770", "880",
  ])
})

test("Profile shows useful empty states when no rounds or achievements are available", () => {
  render(<ProfilePage roundHistory={[]} lifetimeStats={{}} achievementStats={{}} />)

  expect(screen.getByRole("heading", { name: "Last 0 rounds" })).not.toBeNull()
  expect(screen.getByText("Play a round to establish form")).not.toBeNull()
  expect(screen.getByText("No field record")).not.toBeNull()
})

test("Profile tolerates null names and malformed recent rounds", () => {
  const { container } = render(<ProfilePage playerName={null} roundHistory={[null, undefined, {}, { score: "bad" }]} />)
  expect(screen.getByRole("heading", { name: "Player" })).not.toBeNull()
  expect(screen.getByRole("heading", { name: "Last 4 rounds" })).not.toBeNull()
  expect(container.querySelectorAll('.profileFormToken[title="0 score"]').length).toBe(4)
})

test("achievement tabs label and control their displayed panel", () => {
  renderProfile()
  const panel = screen.getByRole("tabpanel")
  for (const tab of screen.getAllByRole("tab")) {
    expect(tab.getAttribute("aria-controls")).toBe(panel.id)
    fireEvent.click(tab)
    expect(panel.getAttribute("aria-labelledby")).toBe(tab.id)
    expect(tab.getAttribute("aria-selected")).toBe("true")
    expect(panel.contains(document.querySelector(".achievementsMainArea"))).toBe(true)
  }
})

test("Change portrait links to Shop portrait category with Profile return context", () => {
  render(
    <MemoryRouter initialEntries={["/profile"]}>
      <ProfilePage />
    </MemoryRouter>
  )
  const changePortraitLink = screen.getByRole("link", { name: /Change portrait/i })
  expect(changePortraitLink.getAttribute("href")).toBe("/shop")
})

test("achievements constellation uses flat slanted progress bars without glossy dashboard bars", () => {
  const { container } = renderProfile()
  expect(container.querySelector(".gameProgress")).toBeNull()
  expect(container.querySelectorAll(".achievementProgressTrack").length).toBeGreaterThan(0)
})
