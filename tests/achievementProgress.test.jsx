import { render, screen } from "@testing-library/react"
import { expect, test } from "vitest"
import { ACHIEVEMENT_REWARDS } from "../src/game/achievements/rewards.js"
import AchievementTile from "../src/components/achievements/AchievementTile.jsx"
import { evaluateAchievements } from "../src/game/achievements/evaluateAchievements.js"

test("every achievement has a distinct equippable reward and original art", () => {
  const goals = evaluateAchievements({})
  expect(ACHIEVEMENT_REWARDS.map(item => item.achievementId).sort()).toEqual(goals.map(goal => goal.id).sort())
  for (const key of ["dbId", "id", "imageSrc"]) {
    expect(new Set(ACHIEVEMENT_REWARDS.map(item => item[key])).size).toBe(goals.length)
  }
})

test("persisted medals retain their full progress bar without current metrics", () => {
  const achievement = evaluateAchievements({}, { persistedUnlockedIds: ["easy-rounds-1"] })
    .find((item) => item.id === "easy-rounds-1")
  const { container } = render(<AchievementTile achievement={achievement} />)
  expect(screen.queryByText("N/A")).toBeNull()
  expect(container.querySelector("[role=progressbar]").getAttribute("aria-valuenow")).toBe("100")
  expect(screen.getByRole("article").getAttribute("aria-label")).toContain("Unlocked")
  expect(container.querySelector(".achievementProgress").dataset.progressTone).toBe("lime")
})

test("achievement tiles assign cyan to standard locked goals and pink to locked master banners", () => {
  const evaluated = evaluateAchievements({ totalRounds: 3 })
  const lockedMetric = evaluated.find((item) => item.id === "easy-rounds-10")
  const lockedMaster = evaluated.find((item) => item.type === "categoryMaster" && item.masterCategoryKey === "rounds")

  const { container, rerender } = render(<AchievementTile achievement={lockedMetric} />)
  expect(container.querySelector(".achievementProgress").dataset.progressTone).toBe("cyan")
  expect(container.querySelector(".achievementMedal.isProgressing")).not.toBeNull()

  rerender(<AchievementTile achievement={lockedMaster} variant="featuredBanner" />)
  expect(container.querySelector(".achievementProgress").dataset.progressTone).toBe("pink")
  expect(container.querySelector(".gameProgress")).toBeNull()
})
