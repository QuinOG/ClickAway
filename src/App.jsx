import { lazy, useCallback, useEffect, useState } from "react"
import { Navigate, Route, Routes, useLocation } from "react-router-dom"
import { MotionConfig } from "motion/react"

import { isValidModeId } from "./app/appAccountStateHelpers.js"
import { useFeedbackPreferences } from "./app/useFeedbackPreferences.js"
import { getMotionConfigPreference } from "./app/feedbackPreferences.js"
import { APP_ROUTE } from "./app/routeMetadata.js"
import { useAchievementSync } from "./app/useAchievementSync.js"
import { useAppDerivedState } from "./app/useAppDerivedState.js"
import { useAppPlayerState } from "./app/useAppPlayerState.js"
import { useAuthSession } from "./app/useAuthSession.js"
import { usePendingDuelCount } from "./app/usePendingDuelCount.js"
import { usePlayerProgressionUpdates } from "./app/usePlayerProgressionUpdates.js"
import { useProgressSync } from "./app/useProgressSync.js"
import { useShopActions } from "./app/useShopActions.js"
import { DIFFICULTIES as MODES } from "./constants/gameModesConfig.js"
import { ROUND_PHASE } from "./constants/gameConstants.js"
import { normalizeBuildWalkthrough } from "./constants/buildWalkthrough.js"
import { hasUnseenUnlockedParts, normalizeSeenUnlockPartIds } from "./utils/unlockWallUtils.js"
import { loadRouteModule, prefetchRouteModule } from "./app/routeModules.js"

import Layout from "./components/Layout.jsx"
import ClickAwayBrand from "./components/ClickAwayBrand.jsx"
import ProtectedRoute from "./components/routing/ProtectedRoute.jsx"

import LoginPage from "./pages/LoginPage.jsx"

const SupportPage = lazy(() => import("./pages/SupportPage.jsx"))
const SignupPage = lazy(() => import("./pages/SignupPage.jsx"))
const DevPage = lazy(() => import("./pages/DevPage.jsx"))
const GamePage = lazy(() => loadRouteModule(APP_ROUTE.PLAY))
const HelpPage = lazy(() => loadRouteModule(APP_ROUTE.HELP))
const HistoryPage = lazy(() => loadRouteModule(APP_ROUTE.HISTORY))
const LeaderboardPage = lazy(() => loadRouteModule(APP_ROUTE.LADDER))
const ChallengesPage = lazy(() => loadRouteModule(APP_ROUTE.DUELS))
const ArmoryPage = lazy(() => loadRouteModule(APP_ROUTE.ARMORY))
const ProfilePage = lazy(() => loadRouteModule(APP_ROUTE.PROFILE))
const ShopPage = lazy(() => loadRouteModule(APP_ROUTE.SHOP))
const UiKitPage = import.meta.env.DEV
  ? lazy(() => import("./pages/UiKitPage.jsx"))
  : null

function SessionLoadingScreen() {
  const { pathname } = useLocation()
  useEffect(() => {
    if (pathname === APP_ROUTE.ROOT || pathname === APP_ROUTE.GUEST) {
      void prefetchRouteModule(APP_ROUTE.PLAY)
    }
  }, [pathname])

  useEffect(() => {
    document.title = "Entering the arena | ClickAway"
  }, [])

  return (
    <main className="sessionArrival" aria-labelledby="session-arrival-title" aria-busy="true">
      <h1 id="session-arrival-title" aria-label="Opening ClickAway"><ClickAwayBrand /></h1>
      <div className="sessionProgress" role="progressbar" aria-label="Loading ClickAway"><span /></div>
      <p>Loading arena…</p>
    </main>
  )
}

export default function App() {
  const { state, search } = useLocation()
  const challengeParams = new URLSearchParams(search)
  const hasScoreChallenge = challengeParams.has("score") || challengeParams.get("daily") === "1"
  const { preferences } = useFeedbackPreferences()
  const [gamePhase, setGamePhase] = useState(ROUND_PHASE.READY)
  const {
    // auth + identity
    isAdmin,
    isAuthed,
    setIsAuthed,
    playerUserId,
    playerUsername,

    // progression
    coins,
    levelXp,
    rankMmr,
    rankedState,

    // inventory + cosmetics
    ownedItemIds,
    equippedButtonSkinId,
    equippedArenaThemeId,
    equippedProfileImageId,

    // game/session state
    selectedModeId,
    setSelectedModeId,
    roundHistory,
    dailyBonusAvailable,
    dailyGoals,
    lifetimeStats,
    loadoutStats,
    totalRoundCount,

    // achievements
    unlockedAchievementIds,
    setUnlockedAchievementIds,
    savedLoadouts,
    setSavedLoadouts,
    activeLoadoutId,
    setActiveLoadoutId,
    buildWalkthrough,
    setBuildWalkthrough,
    seenUnlockPartIds,
    setSeenUnlockPartIds,
    applyProgress,
    applyAuthenticatedSession,
    resetPlayerState,
  } = useAppPlayerState()

  const {
    equippedButtonSkin,
    equippedArenaTheme,
    equippedProfileImage,
    levelProgress,
    hasRankedHistory,
    rankProgress,
    playerLeaderboardStats,
    achievementStats,
    unlockedAchievementIdsFromStats,
    activeLoadout,
  } = useAppDerivedState({
    equippedButtonSkinId,
    equippedArenaThemeId,
    equippedProfileImageId,
    levelXp,
    rankMmr,
    rankedState,
    roundHistory,
    lifetimeStats,
    coins,
    unlockedAchievementIds,
    savedLoadouts,
    activeLoadoutId,
  })

  const { authReady, guestId, handleGuestStart, handleLogin, handleSignup, handleLogout } = useAuthSession({
    setIsAuthed,
    applyAuthenticatedSession,
    resetPlayerState,
  })

  const { persistIntent, waitForPendingProgress } = useProgressSync({
    isAuthed,
    applyProgress,
  })

  const handleLoadoutStateChange = useCallback((nextState = {}) => {
    const nextSavedLoadouts = Array.isArray(nextState.savedLoadouts)
      ? nextState.savedLoadouts
      : savedLoadouts
    const nextActiveLoadoutId = nextState.activeLoadoutId || activeLoadoutId

    setSavedLoadouts(nextSavedLoadouts)
    setActiveLoadoutId(nextActiveLoadoutId)
    void persistIntent({
      savedLoadouts: nextSavedLoadouts,
      activeLoadoutId: nextActiveLoadoutId,
    })
  }, [
    activeLoadoutId,
    persistIntent,
    savedLoadouts,
    setActiveLoadoutId,
    setSavedLoadouts,
  ])

  const handleBuildWalkthroughChange = useCallback((nextBuildWalkthrough = {}) => {
    const normalizedBuildWalkthrough = normalizeBuildWalkthrough(nextBuildWalkthrough)

    setBuildWalkthrough(normalizedBuildWalkthrough)
    void persistIntent({
      buildWalkthrough: normalizedBuildWalkthrough,
    })
  }, [
    persistIntent,
    setBuildWalkthrough,
  ])

  useAchievementSync({
    inlineResults: gamePhase === ROUND_PHASE.GAME_OVER,
    unlockedAchievementIds,
    setUnlockedAchievementIds,
    unlockedAchievementIdsFromStats,
    sessionKey: isAuthed ? playerUserId : "",
  })

  const { handleRoundComplete } = usePlayerProgressionUpdates({
    isAuthed: isAuthed || Boolean(guestId),
    applyProgress,
  })

  const { handlePurchase, handleEquip } = useShopActions({
    isAuthed,
    coins,
    ownedItemIds,
    applyProgress,
    waitForPendingProgress,
  })

  const handleSeenUnlockPartIdsChange = useCallback((nextSeenUnlockPartIds = []) => {
    const normalizedSeenUnlockPartIds = normalizeSeenUnlockPartIds(nextSeenUnlockPartIds)

    setSeenUnlockPartIds(normalizedSeenUnlockPartIds)
    void persistIntent({ seenUnlockPartIds: normalizedSeenUnlockPartIds })
  }, [persistIntent, setSeenUnlockPartIds])

  const handleModeChange = useCallback((nextModeId) => {
    if (!isValidModeId(nextModeId)) return
    setSelectedModeId(nextModeId)
  }, [setSelectedModeId])

  const pendingDuelCount = usePendingDuelCount({ isAuthed, sessionKey: isAuthed ? playerUserId : "" })

  if (!authReady) {
    return <SessionLoadingScreen />
  }

  // Hidden until the first round, so a new player's first stop is the game.
  const showArmoryUnlockBadge = totalRoundCount > 0 && hasUnseenUnlockedParts(levelProgress.level, seenUnlockPartIds)

  return (
    <MotionConfig reducedMotion={getMotionConfigPreference(preferences)}>
    <Routes>
      <Route path="/support" element={<SupportPage signedIn={isAuthed} admin={isAuthed && isAdmin} />} />
      <Route
        element={
          <Layout
            isAdmin={isAuthed && isAdmin}
            isAuthed={isAuthed}
            onLogout={handleLogout}
            coins={coins}
            level={levelProgress.level}
            accuracyPercent={playerLeaderboardStats.accuracyPercent}
            bestScore={playerLeaderboardStats.bestScore}
            bestStreak={playerLeaderboardStats.bestStreak}
            rankProgress={rankProgress}
            rankLabel={rankProgress.tierLabel}
            rankMmr={rankProgress.mmr}
            gamePhase={gamePhase}
            playerName={playerUsername}
            profileImageSrc={equippedProfileImage?.imageSrc}
            profileImageClassName={equippedProfileImage?.effectClass}
            equippedProfileImage={equippedProfileImage}
            showArmoryUnlockBadge={showArmoryUnlockBadge}
            pendingDuelCount={pendingDuelCount}
          />
        }
      >
        <Route
          path={APP_ROUTE.ROOT}
          element={<Navigate to={isAuthed ? APP_ROUTE.PLAY : APP_ROUTE.GUEST} replace />}
        />

        <Route
          path={APP_ROUTE.GUEST}
          element={isAuthed && !hasScoreChallenge ? <Navigate to={APP_ROUTE.PLAY} replace /> : (
            <GamePage
              key={search}
              scoreChallenge
              onPhaseChange={setGamePhase}
              onGuestStart={isAuthed ? undefined : handleGuestStart}
              onRoundComplete={handleRoundComplete}
              selectedModeId="normal"
              playerRecentRounds={roundHistory}
              playerBestScore={playerLeaderboardStats.bestScore}
              lifetimeStats={lifetimeStats}
              savedLoadouts={savedLoadouts}
              activeLoadoutId={activeLoadoutId}
              activeLoadout={activeLoadout}
              playerLevel={levelProgress.level}
              buttonSkinClass={equippedButtonSkin?.effectClass}
              buttonSkinImageSrc={equippedButtonSkin?.imageSrc}
              buttonSkinImageScale={equippedButtonSkin?.gameImageScale ?? equippedButtonSkin?.imageScale}
              arenaThemeClass={equippedArenaTheme?.effectClass}
            />
          )}
        />

        <Route
          path={APP_ROUTE.LOGIN}
          element={
            isAuthed
              ? <Navigate to={APP_ROUTE.PLAY} replace />
              : <LoginPage onLogin={handleLogin} hasGuestProgress={Boolean(guestId && totalRoundCount)} />
          }
        />

        <Route
          path={APP_ROUTE.SIGNUP}
          element={
            isAuthed
              ? <Navigate to={APP_ROUTE.PLAY} replace />
              : <SignupPage onSignup={handleSignup} hasGuestProgress={Boolean(guestId && totalRoundCount)} />
          }
        />

        <Route
          path={APP_ROUTE.HELP}
          element={
            <ProtectedRoute isAuthed={isAuthed}>
              <HelpPage />
            </ProtectedRoute>
          }
        />

        <Route
          path={APP_ROUTE.PLAY}
          element={
            <ProtectedRoute isAuthed={isAuthed}>
              <GamePage
                onPhaseChange={setGamePhase}
                onRoundComplete={handleRoundComplete}
                selectedModeId={selectedModeId}
                onModeChange={handleModeChange}
                playerLevel={levelProgress.level}
                playerCoins={coins}
                playerOwnedItemIds={ownedItemIds}
                playerXpIntoLevel={levelProgress.xpIntoLevel}
                playerXpToNextLevel={levelProgress.xpToNextLevel}
                playerRankMmr={rankProgress.mmr}
                playerRankLabel={rankProgress.tierLabel}
                playerRankProgress={rankProgress}
                playerRankedState={rankedState}
                playerHasRankedHistory={hasRankedHistory}
                playerRecentRounds={roundHistory}
                serverDailyBonusAvailable={dailyBonusAvailable}
                serverDailyGoals={dailyGoals}
                playerBestScore={playerLeaderboardStats.bestScore}
                lifetimeStats={lifetimeStats}
                loadoutStats={loadoutStats}
                savedLoadouts={savedLoadouts}
                activeLoadoutId={activeLoadoutId}
                activeLoadout={activeLoadout}
                onLoadoutStateChange={handleLoadoutStateChange}
                buildWalkthrough={buildWalkthrough}
                onBuildWalkthroughChange={handleBuildWalkthroughChange}
                seenUnlockPartIds={seenUnlockPartIds}
                buttonSkinClass={equippedButtonSkin?.effectClass}
                buttonSkinImageSrc={equippedButtonSkin?.imageSrc}
                buttonSkinImageScale={
                  equippedButtonSkin?.gameImageScale ??
                  equippedButtonSkin?.imageScale
                }
                arenaThemeClass={equippedArenaTheme?.effectClass}
                achievementStats={achievementStats}
                unlockedAchievementIds={unlockedAchievementIds}
              />
            </ProtectedRoute>
          }
        />

        <Route
          path={APP_ROUTE.ARMORY}
          element={
            <ProtectedRoute isAuthed={isAuthed}>
              <ArmoryPage
                playerId={playerUserId}
                modes={MODES}
                selectedModeId={selectedModeId}
                onModeChange={handleModeChange}
                playerLevel={levelProgress.level}
                savedLoadouts={savedLoadouts}
                activeLoadoutId={activeLoadoutId}
                onLoadoutStateChange={handleLoadoutStateChange}
                buildWalkthrough={buildWalkthrough}
                onBuildWalkthroughChange={handleBuildWalkthroughChange}
                seenUnlockPartIds={seenUnlockPartIds}
                onSeenUnlockPartIdsChange={handleSeenUnlockPartIdsChange}
                buttonSkinClass={equippedButtonSkin?.effectClass}
                buttonSkinImageSrc={equippedButtonSkin?.imageSrc}
                buttonSkinImageScale={
                  equippedButtonSkin?.gameImageScale ??
                  equippedButtonSkin?.imageScale
                }
                arenaThemeClass={equippedArenaTheme?.effectClass}
                loadoutStats={loadoutStats}
              />
            </ProtectedRoute>
          }
        />

        <Route
          path={APP_ROUTE.SHOP}
          element={
            <ProtectedRoute isAuthed={isAuthed}>
              <ShopPage
                locationState={state}
                playerName={playerUsername}
                coins={coins}
                ownedItems={ownedItemIds}
                onPurchase={handlePurchase}
                onEquip={handleEquip}
                equippedButtonSkinId={equippedButtonSkinId}
                equippedArenaThemeId={equippedArenaThemeId}
                equippedProfileImageId={equippedProfileImageId}
              />
            </ProtectedRoute>
          }
        />

        <Route
          path={APP_ROUTE.HISTORY}
          element={
            <ProtectedRoute isAuthed={isAuthed}>
              <HistoryPage
                onModeChange={handleModeChange}
                pilotPortrait={equippedProfileImage?.pilotPortrait}
                playerName={playerUsername}
                currentRank={rankProgress}
                roundHistory={roundHistory}
                totalRoundCount={totalRoundCount}
                careerBestScore={lifetimeStats?.bestSingleScore ?? null}
              />
            </ProtectedRoute>
          }
        />

        <Route
          path={APP_ROUTE.LADDER}
          element={
            <ProtectedRoute isAuthed={isAuthed}>
              <LeaderboardPage
                isAuthed={isAuthed}
                onModeChange={handleModeChange}
                currentPlayerStats={playerLeaderboardStats}
                currentUserId={playerUserId}
                currentUsername={playerUsername}
                currentRankProgress={rankProgress}
                currentProfileImage={equippedProfileImage}
                roundHistory={roundHistory}
              />
            </ProtectedRoute>
          }
        />

        <Route
          path={APP_ROUTE.DUELS}
          element={
            <ProtectedRoute isAuthed={isAuthed}>
              <ChallengesPage currentUserId={playerUserId} currentUsername={playerUsername} currentPilotPortrait={equippedProfileImage?.pilotPortrait} />
            </ProtectedRoute>
          }
        />

        <Route
          path={APP_ROUTE.PROFILE}
          element={
            <ProtectedRoute isAuthed={isAuthed}>
              <ProfilePage
                onLogout={handleLogout}
                playerName={playerUsername}
                levelProgress={levelProgress}
                rankProgress={rankProgress}
                roundHistory={roundHistory}
                lifetimeStats={lifetimeStats}
                loadoutStats={loadoutStats}
                savedLoadouts={savedLoadouts}
                equippedProfileImage={equippedProfileImage}
                achievementStats={achievementStats}
                persistedAchievementIds={unlockedAchievementIds}
                ownedItemIds={ownedItemIds}
                equippedButtonSkinId={equippedButtonSkinId}
                onEquip={handleEquip}
              />
            </ProtectedRoute>
          }
        />

        {isAuthed && isAdmin && <Route path="/dev" element={<DevPage />} />}
        {UiKitPage ? <Route path="/__ui-kit" element={<UiKitPage />} /> : null}
      </Route>

      <Route path="*" element={<Navigate to={APP_ROUTE.ROOT} replace />} />
    </Routes>
    </MotionConfig>
  )
}
