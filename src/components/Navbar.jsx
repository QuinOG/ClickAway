import {
  ClockCounterClockwise,
  Coins,
  Crosshair,
  DotsThree,
  GameController,
  Question,
  ShoppingBag,
  Sword,
  Trophy,
  UserCircle,
} from "@phosphor-icons/react"
import { useEffect, useId, useRef, useState } from "react"
import { Link, NavLink, useLocation } from "react-router-dom"

import {
  APP_ROUTE,
  GUEST_ROUTES,
  MOBILE_DOCK_ROUTES,
  MOBILE_MORE_ROUTES,
  ROUTE_GROUP,
  getMobileNavigationState,
  getRoutesForGroup,
} from "../app/routeMetadata.js"
import { prefetchRouteModule } from "../app/routeModules.js"
import { useActionFeedback } from "../hooks/useActionFeedback.js"
import PlayerPortrait from "./art/PlayerPortrait.jsx"
import ShellIdentityPass from "./ShellIdentityPass.jsx"
import { MobileSheet } from "./ui/index.js"
import { InterpolatedNumber } from "./ui/status/InterpolatedNumber.jsx"
import { CoinIcon, GemIcon, GearIcon, RouteEmblem } from "./art/GameIcons.jsx"

const ICON_BY_KEY = {
  play: GameController,
  armory: Crosshair,
  shop: ShoppingBag,
  profile: UserCircle,
  ladder: Trophy,
  duels: Sword,
  history: ClockCounterClockwise,
  help: Question,
}

const ALL_SHELL_ROUTES = [
  ...getRoutesForGroup(ROUTE_GROUP.PRIMARY),
  ...getRoutesForGroup(ROUTE_GROUP.COLLECTION),
  ...getRoutesForGroup(ROUTE_GROUP.COMPETITION),
  ...getRoutesForGroup(ROUTE_GROUP.SUPPORT),
]
const PRIMARY_TILE_IDS = ["play", "armory", "shop", "ladder", "duels"]
const UTILITY_IDS = ["profile", "history", "help"]
const PRIMARY_TILE_ROUTES = PRIMARY_TILE_IDS.map((id) => ALL_SHELL_ROUTES.find((route) => route.id === id)).filter(Boolean)
const UTILITY_ROUTES = UTILITY_IDS.map((id) => ALL_SHELL_ROUTES.find((route) => route.id === id)).filter(Boolean)

function RouteIcon({ route, size = 17, active = false, illustrated = false }) {
  if (illustrated && route?.icon) return <RouteEmblem routeKey={route.icon} size={size} />
  const Icon = ICON_BY_KEY[route?.icon] ?? DotsThree
  return <Icon size={size} weight={active ? "fill" : "bold"} aria-hidden="true" />
}

function PendingBadge({ count = 0 }) {
  const normalizedCount = Math.max(0, Number(count) || 0)
  if (normalizedCount === 0) return null

  return (
    <span className="navPendingBadge" aria-label={`${normalizedCount} pending ${normalizedCount === 1 ? "duel" : "duels"}`}>
      {normalizedCount > 9 ? "9+" : normalizedCount}
    </span>
  )
}

function ShellNavLink({ route, className = "navItem", pendingDuelCount = 0, showArmoryUnlockBadge = false, onNavigate, illustrated = false, iconSize = 17, iconOnly = false }) {
  const { signalAction } = useActionFeedback()

  return (
    <NavLink
      to={route.path}
      end
      className={({ isActive }) => `${className} ${isActive ? "active" : ""}`.trim()}
      onClick={(event) => {
        signalAction(event.currentTarget, { silent: true })
        onNavigate?.(event)
      }}
      onPointerEnter={() => prefetchRouteModule(route.path)}
      onFocus={() => prefetchRouteModule(route.path)}
      aria-label={iconOnly ? route.label : undefined}
      title={iconOnly ? route.label : undefined}
    >
      {({ isActive }) => (
        <>
          <span className="navItemIcon"><RouteIcon route={route} active={isActive} illustrated={illustrated} size={iconSize} /></span>
          <span className={iconOnly ? "navItemLabel uiVisuallyHidden" : "navItemLabel"}>{route.label}</span>
          {route.id === "duels" ? <PendingBadge count={pendingDuelCount} /> : null}
          {route.id === "armory" && showArmoryUnlockBadge ? <b className="navNewBadge">New</b> : null}
        </>
      )}
    </NavLink>
  )
}

function MoreTileLink({ route, pendingDuelCount, onNavigate }) {
  const { signalAction } = useActionFeedback()
  const category = route.group === ROUTE_GROUP.COLLECTION ? "Collection" : route.group === ROUTE_GROUP.COMPETITION ? "Competition" : "Support"
  return (
    <NavLink to={route.path} end aria-label={route.label} aria-description={category}
      className={({ isActive }) => `mobileMoreLink consoleMoreTile${isActive ? " active" : ""}`}
      onClick={(event) => { signalAction(event.currentTarget, { silent: true }); onNavigate?.(event) }}
      onPointerEnter={() => prefetchRouteModule(route.path)} onFocus={() => prefetchRouteModule(route.path)}>
      {({ isActive }) => <>
        <span className="navItemIcon">{route.id === "help" ? <img className="gameIcon gameArt" src="/art/nav/help-book.png" alt="" aria-hidden="true" width="32" height="32" decoding="async" /> : <RouteIcon route={route} active={isActive} illustrated size={32} />}</span>
        <span className="consoleMoreText"><span className="navItemLabel">{route.label}</span><span className="mobileMoreCategory">{category}</span></span>
        {route.id === "duels" ? <PendingBadge count={pendingDuelCount} /> : null}
      </>}
    </NavLink>
  )
}

function CompactAvatar({ username, profileImage }) {
  const hasImage = Boolean(profileImage?.imageSrc)
  const className = [
    "shellAvatar",
    profileImage?.effectClass,
    hasImage ? "hasImage" : "",
  ].filter(Boolean).join(" ")

  return (
    <span
      className={className}
      aria-hidden="true"
    >
      {hasImage ? (
        <img className="shellAvatarImage" src={profileImage.imageSrc} alt="" width="512" height="512" decoding="async" />
      ) : (
        <PlayerPortrait name={username} portrait={profileImage?.pilotPortrait} size={36} />
      )}
    </span>
  )
}

export default function Navbar({
  isArmoryRoute = false,
  isAuthed,
  isCollapsed = false,
  playerUsername = "Player",
  equippedProfileImage = null,
  coins = 0,
  level = 1,
  accuracyPercent = 0,
  bestScore = 0,
  bestStreak = 0,
  rankProgress = null,
  rankLabel = "Unranked",
  rankMmr = 0,
  pendingDuelCount = 0,
  showArmoryUnlockBadge = false,
  isIdentityLoading = false,
  isOffline = false,
  onLogout,
  onOpenSettings,
}) {
  const location = useLocation()
  const { pathname } = location
  const identityPopoverId = `shell-player-${useId().replaceAll(":", "")}`
  const identityWrapRef = useRef(null)
  const identityTriggerRef = useRef(null)
  const suppressIdentityFocusOpenRef = useRef(false)
  const moreTriggerRef = useRef(null)
  const [identityOpenPath, setIdentityOpenPath] = useState(null)
  const [moreOpenPath, setMoreOpenPath] = useState(null)
  const [menuLocation, setMenuLocation] = useState(location)
  // Dismiss menus permanently when navigation or live play hides them.
  if (menuLocation !== location || (isCollapsed && (identityOpenPath || moreOpenPath))) {
    setMenuLocation(location)
    setIdentityOpenPath(null)
    setMoreOpenPath(null)
  }
  const isIdentityOpen = !isCollapsed && identityOpenPath === pathname
  const isMoreOpen = !isCollapsed && moreOpenPath === pathname
  const mobileNavigation = getMobileNavigationState(pathname)
  const resolvedRankLabel = rankProgress?.tierLabel || rankLabel || "Unranked"
  const displayCoins = Number.isFinite(coins) ? Math.max(0, coins).toLocaleString() : "0"
  const displayLevel = Number.isFinite(level) ? Math.max(1, level).toLocaleString() : "1"

  useEffect(() => {
    if (!isIdentityOpen) return undefined

    function handlePointerDown(event) {
      if (!identityWrapRef.current?.contains(event.target)) {
        setIdentityOpenPath(null)
      }
    }

    function handleKeyDown(event) {
      if (event.key !== "Escape") return
      event.preventDefault()
      setIdentityOpenPath(null)
      suppressIdentityFocusOpenRef.current = true
      identityTriggerRef.current?.focus()
      window.requestAnimationFrame(() => {
        suppressIdentityFocusOpenRef.current = false
      })
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [isIdentityOpen])

  function openIdentity() {
    if (suppressIdentityFocusOpenRef.current) return
    setIdentityOpenPath(pathname)
  }

  function closeIdentity() {
    setIdentityOpenPath(null)
  }

  function closeMore() {
    setMoreOpenPath(null)
  }

  function openSettings() {
    setMoreOpenPath(null)
    onOpenSettings?.(moreTriggerRef.current)
  }

  function handleMoreNavigation() {
    setMoreOpenPath(null)
  }

  return (
    <>
      <header
        className={`topbar ${isArmoryRoute ? "topbarArmory" : ""} ${isCollapsed ? "isCollapsed" : ""}`.trim()}
        aria-hidden={isCollapsed || undefined}
        inert={isCollapsed || undefined}
      >
        <div className="topbarInner">
          <Link
            className="brandCluster"
            to={isAuthed ? APP_ROUTE.PLAY : APP_ROUTE.LOGIN}
            onPointerEnter={() => isAuthed && prefetchRouteModule(APP_ROUTE.PLAY)}
            onFocus={() => isAuthed && prefetchRouteModule(APP_ROUTE.PLAY)}
            aria-label={isAuthed ? "ClickAway, go to Play" : "ClickAway, go to log in"}
          >
            <span className="brandLogo" aria-hidden="true">
              <img className="brandLogoImage" src="/brand/clickaway-mark.png" alt="" width="128" height="128" decoding="async" />
            </span>
            <span className="brandText">
              <span className="brand">ClickAway</span>
              <span className="brandTag">Precision Arena</span>
            </span>
          </Link>

          {isAuthed ? (
            <nav className="desktopNav consoleNav" aria-label="Primary navigation">
              <div className="consoleNavTabs">
                {PRIMARY_TILE_ROUTES.map((route) => (
                  <ShellNavLink
                    key={route.id}
                    route={route}
                    className={`navItem consoleNavTab consoleNavTab-${route.id}`}
                    illustrated
                    iconSize={26}
                    pendingDuelCount={pendingDuelCount}
                    showArmoryUnlockBadge={showArmoryUnlockBadge}
                  />
                ))}
              </div>
              <div className="navUtility consoleNavUtility">
                {UTILITY_ROUTES.map((route) => (
                  <ShellNavLink
                    key={route.id}
                    route={route}
                    className="navItem consoleNavIcon"
                    illustrated
                    iconOnly
                    iconSize={24}
                  />
                ))}
                <button
                  type="button"
                  className="navItem navSettingsButton consoleNavIcon"
                  onClick={onOpenSettings}
                  disabled={!onOpenSettings}
                  aria-label="Open feedback settings"
                  title="Settings"
                >
                  <span className="navItemIcon"><GearIcon size={24} /></span>
                  <span className="navItemLabel uiVisuallyHidden" aria-hidden="true">Settings</span>
                </button>
              </div>
            </nav>
          ) : (
            <nav className="guestNav" aria-label="Account navigation">
              {GUEST_ROUTES.map((route) => (
                <NavLink
                  key={route.id}
                  to={route.path}
                  end
                  className={({ isActive }) => `guestNavLink ${isActive ? "active" : ""}`.trim()}
                >
                  {route.label}
                </NavLink>
              ))}
            </nav>
          )}

          {isAuthed ? (
            <div
              className="shellIdentityWrap"
              ref={identityWrapRef}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) closeIdentity()
              }}
            >
              <button
                ref={identityTriggerRef}
                type="button"
                className="shellIdentityButton"
                aria-haspopup="dialog"
                aria-expanded={isIdentityOpen}
                aria-controls={identityPopoverId}
                onClick={() => isIdentityOpen ? closeIdentity() : openIdentity()}
              >
                <CompactAvatar username={playerUsername} profileImage={equippedProfileImage} />
                <span className="shellIdentityText">
                  <span className="shellIdentityName">
                    {isIdentityLoading ? "Loading player…" : playerUsername}
                  </span>
                  <span className="shellIdentityRank">
                    {isOffline ? "Offline" : resolvedRankLabel}
                  </span>
                </span>
                <span className="shellIdentityProgress" aria-label={`${displayCoins} coins, level ${displayLevel}`}>
                  <span className="shellResource shellResourceCoins"><CoinIcon size={16} /><InterpolatedNumber value={coins} /></span>
                  <span className="shellResource shellResourceLevel"><GemIcon size={16} />Lv {displayLevel}</span>
                </span>
              </button>

              {isIdentityOpen ? (
                <ShellIdentityPass
                  id={identityPopoverId}
                  className="shellIdentityPopover"
                  role="dialog"
                  username={playerUsername}
                  profileImage={equippedProfileImage}
                  profileHref={APP_ROUTE.PROFILE}
                  onNavigate={closeIdentity}
                  onLogout={onLogout}
                  rankProgress={rankProgress}
                  rankLabel={rankLabel}
                  rankMmr={rankMmr}
                  accuracyPercent={accuracyPercent}
                  bestScore={bestScore}
                  bestStreak={bestStreak}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      {isAuthed ? (
        <nav
          className={`mobileDock ${isCollapsed ? "isCollapsed" : ""}`.trim()}
          aria-label="Mobile navigation"
          aria-hidden={isCollapsed || undefined}
          inert={isCollapsed || undefined}
        >
          <div className="mobileDockInner">
            {MOBILE_DOCK_ROUTES.map((route) => (
              <ShellNavLink key={route.id} route={route} className="mobileDockItem" illustrated iconSize={24} pendingDuelCount={pendingDuelCount} showArmoryUnlockBadge={showArmoryUnlockBadge} />
            ))}
            <button
              ref={moreTriggerRef}
              type="button"
              className={`mobileDockItem mobileMoreTrigger ${mobileNavigation.isMoreActive ? "active" : ""}`.trim()}
              aria-haspopup="dialog"
              aria-expanded={isMoreOpen}
              aria-current={mobileNavigation.isMoreActive ? "page" : undefined}
              onClick={() => {
                setMoreOpenPath(pathname)
              }}
            >
              <span className="navItemIcon">
                {mobileNavigation.activeMoreRoute ? (
                  <RouteIcon route={mobileNavigation.activeMoreRoute} active illustrated size={24} />
                ) : (
                  <DotsThree size={22} weight="bold" aria-hidden="true" />
                )}
              </span>
              <span className="navItemLabel">{mobileNavigation.moreLabel}</span>
              {!mobileNavigation.activeMoreRoute || mobileNavigation.activeMoreRoute.id === "duels" ? (
                <PendingBadge count={pendingDuelCount} />
              ) : null}
            </button>
          </div>
        </nav>
      ) : null}

      <MobileSheet
        open={isMoreOpen}
        onOpenChange={(nextOpen) => (nextOpen ? setMoreOpenPath(pathname) : closeMore())}
        triggerRef={moreTriggerRef}
        title="More"
        description="Collection, competition, support, and arena settings."
        className="mobileMoreBackdrop"
        surfaceClassName="mobileMoreSheet consoleMoreSheet"
      >
        <div className="consoleMoreGrid">
          {MOBILE_MORE_ROUTES.map((route) => (
            <MoreTileLink key={route.id} route={route} pendingDuelCount={pendingDuelCount} onNavigate={handleMoreNavigation} />
          ))}
          <button type="button" className="mobileMoreLink mobileMoreSettings consoleMoreTile" aria-label="Settings, Support" onClick={openSettings} disabled={!onOpenSettings}>
            <span className="navItemIcon"><GearIcon size={32} /></span>
            <span className="consoleMoreText"><span className="navItemLabel">Settings</span><span className="mobileMoreCategory">Sound and motion</span></span>
          </button>
        </div>
      </MobileSheet>
    </>
  )
}
