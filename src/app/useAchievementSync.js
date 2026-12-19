import { useEffect, useRef } from "react"
import toast from "react-hot-toast"

import { ACHIEVEMENTS } from "../game/achievements/achievementsList.js"
import { mergeUnlockedAchievementIds } from "./appAccountStateHelpers.js"
import { useFeedbackPreferences } from "./useFeedbackPreferences.js"
import { FEEDBACK_EVENTS } from "../constants/feedbackEvents.js"

const ACHIEVEMENT_TITLE_BY_ID = Object.fromEntries(
  ACHIEVEMENTS.map((achievement) => [achievement.id, achievement.title])
)

export function useAchievementSync({
  unlockedAchievementIds,
  setUnlockedAchievementIds,
  unlockedAchievementIdsFromStats,
  inlineResults = false,
  sessionKey = "",
}) {
  const { emitFeedback } = useFeedbackPreferences()
  const establishedSessionKeyRef = useRef("")
  const reconciledIdsRef = useRef(new Set())

  useEffect(() => {
    if (!sessionKey) {
      establishedSessionKeyRef.current = ""
      reconciledIdsRef.current = new Set()
      return
    }

    const mergedIds = mergeUnlockedAchievementIds(
      unlockedAchievementIds,
      unlockedAchievementIdsFromStats
    )
    const isSessionHydration = establishedSessionKeyRef.current !== sessionKey

    if (isSessionHydration) {
      establishedSessionKeyRef.current = sessionKey
      reconciledIdsRef.current = new Set(mergedIds)
    }

    // Unlocks usually arrive from the server already in the list, so announce
    // anything not seen this session before deciding whether the list changed.
    if (!isSessionHydration) {
      const fresh = mergedIds.filter(id => !reconciledIdsRef.current.has(id) && ACHIEVEMENT_TITLE_BY_ID[id])
      if (fresh.length) {
        if (!inlineResults) {
          const message = fresh.length === 1 ? "Achievement unlocked: " + ACHIEVEMENT_TITLE_BY_ID[fresh[0]] : fresh.length + " achievements unlocked"
          toast.success(message, { duration: 4000 })
        }
        emitFeedback(FEEDBACK_EVENTS.ACHIEVEMENT, {
          eventId: "achievement-" + fresh.join("-"),
          scope: "progression",
        })
      }
      reconciledIdsRef.current = new Set([
        ...reconciledIdsRef.current,
        ...mergedIds,
      ])
    }

    if (mergedIds !== unlockedAchievementIds) {
      setUnlockedAchievementIds(mergedIds)
    }
  }, [
    setUnlockedAchievementIds,
    unlockedAchievementIds,
    unlockedAchievementIdsFromStats,
    emitFeedback,
    inlineResults,
    sessionKey,
  ])
}
