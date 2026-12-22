import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, test, vi } from "vitest"

import ProfilePage from "../src/pages/ProfilePage.jsx"
import { REWARD_BY_ACHIEVEMENT } from "../src/game/achievements/rewards.js"

const { fetchLeaderboard } = vi.hoisted(() => ({ fetchLeaderboard: vi.fn() }))
vi.mock("../src/services/clickAwayHttpApiClient.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchLeaderboard,
}))
beforeEach(() => { fetchLeaderboard.mockReset().mockRejectedValue(new Error("offline")) })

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

function renderProfile(props = {}) {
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
      {...props}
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
    expect(within(medals).getByText("24 / 50")).not.toBeNull()
    expect(within(medals).getByRole("progressbar", { name: "Endurance Grind progress" }).getAttribute("aria-valuenow")).toBe("48")
  })

  test("keeps achievements browsable below the cockpit", () => {
    renderProfile()

    expect(screen.getByRole("heading", { name: "Achievements" })).not.toBeNull()
    for (const name of ["Rounds", "Level", "Master"]) {
      expect(screen.getByRole("region", { name })).not.toBeNull()
    }
    expect(screen.getByRole("button", { name: /^First Round\. / })).not.toBeNull()
    expect(screen.queryByRole("link", { name: "View milestones" })).toBeNull()
  })
})


test("choosing an achievement shows its details and marks only that one as chosen", () => {
  renderProfile()
  const aside = screen.getByRole("complementary", { name: "Selected achievement" })
  const goal = screen.getByRole("button", { name: /^Endurance Grind\. / })
  expect(goal.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(goal)
  expect(goal.getAttribute("aria-pressed")).toBe("true")
  const rows = document.querySelector(".profileGoalRows")
  expect(rows.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1)
  expect(within(aside).getByRole("progressbar", { name: "Endurance Grind progress" }).getAttribute("aria-valuenow")).toBe("48")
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
  fireEvent.click(screen.getByRole("button", { name: /120 score/ }))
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

  expect(screen.getByRole("heading", { name: "Recent rounds" })).not.toBeNull()
  expect(screen.getByText("Play a round to establish form")).not.toBeNull()
  expect(screen.getByText("No field record")).not.toBeNull()
})

test("Profile tolerates null names and malformed recent rounds", () => {
  const { container } = render(<ProfilePage playerName={null} roundHistory={[null, undefined, {}, { score: "bad" }]} />)
  expect(screen.getByRole("heading", { name: "Player" })).not.toBeNull()
  expect(screen.getByRole("heading", { name: "Last 4 rounds" })).not.toBeNull()
  expect(container.querySelectorAll('.profileFormToken[title="0 score"]').length).toBe(4)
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

test("an earned reward can be equipped from the achievement card", async () => {
  const [goalId, reward] = Object.entries(REWARD_BY_ACHIEVEMENT)[0]
  const onEquip = vi.fn().mockResolvedValue({ ok: true })
  const { container } = renderProfile({ persistedAchievementIds: [goalId], ownedItemIds: [reward.id], onEquip })
  const equipName = `Equip ${reward.name}`
  for (const goal of container.querySelectorAll(".profileGoalList button")) {
    if (screen.queryByRole("button", { name: equipName })) break
    fireEvent.click(goal)
  }
  fireEvent.click(screen.getByRole("button", { name: equipName }))
  expect(onEquip).toHaveBeenCalledWith(reward)
  await waitFor(() => expect(screen.getByText(`${reward.name} equipped.`)).not.toBeNull())
})

test("choosing a recent round shows that round's result", () => {
  renderProfile()
  const loss = screen.getByRole("button", { name: /720 score/ })
  fireEvent.click(loss)
  expect(loss.getAttribute("aria-pressed")).toBe("true")
  expect(screen.getByText("-5 RR")).not.toBeNull()
})

test("the podium shows the ladder place only when the ladder answers", async () => {
  fetchLeaderboard.mockResolvedValue({ selfRank: 4 })
  renderProfile({ rankProgress: { tierLabel: "Gold II", rr: 64, rrMax: 100, hasRankedHistory: true } })
  await waitFor(() => expect(screen.getByText("#4 on the Ladder")).not.toBeNull())
})
