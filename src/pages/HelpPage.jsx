import PageHeader from "../components/PageHeader.jsx"
import "../styles/stage-page.css"
import "../features/help/guide-chapters.css"
import "../features/help/guide-rulebook.css"
import { useEffect, useRef } from "react"
import { Link, useLocation } from "react-router-dom"

import { useRevealOnScroll } from "../hooks/useRevealOnScroll.js"
import HelpPoster, { HELP_TOPICS } from "../features/help/components/HelpPoster.jsx"
import HelpFlowSection from "../features/help/components/HelpFlowSection.jsx"
import HelpFaqSection from "../features/help/components/HelpFaqSection.jsx"
import HelpListSection from "../features/help/components/HelpListSection.jsx"
import HelpQuickStartSection from "../features/help/components/HelpQuickStartSection.jsx"
import HelpRankTiersSection from "../features/help/components/HelpRankTiersSection.jsx"
import HelpTableSection from "../features/help/components/HelpTableSection.jsx"
import { HelpAccountCards, HelpModeCards, HelpPowerupCards, HelpProgressionCards, HelpRoundStrip, HelpRuleCards } from "../features/help/components/HelpVisualGuide.jsx"
import {
  ACCOUNT_ROWS,
  ARMORY_DEEP_LINKS,
  CONTROLS_ROWS,
  DATA_SYSTEM_POINTS,
  DIFFICULTY_ROWS,
  FAQ_ITEMS,
  LOADOUT_POINTS,
  MODE_EXPLANATION_POINTS,
  MODE_TUNING_ROWS,
  NAVIGATION_ROWS,
  PERFORMANCE_TIPS,
  POWERUP_ROWS,
  POWERUP_RULES_POINTS,
  PROFILE_POINTS,
  PROGRESSION_POINTS,
  QUICKSTART_CARDS,
  RANK_RULES_POINTS,
  RANK_TIER_ROWS,
  ROUND_FLOW_STEPS,
  SCORING_ROWS,
  SHOP_POINTS,
  TRACKING_POINTS,
} from "../features/help/helpPageStructuredContent.js"

function Rulebook({ label, children }) {
  return (
    <details className="helpRulebook">
      <summary>
        <img src="/art/nav/help-book.png" alt="" width="153" height="160" loading="lazy" decoding="async" />
        {`${label} rules`}
      </summary>
      <div className="helpRulebookBody">{children}</div>
    </details>
  )
}

function Chapter({ id, label, title, children }) {
  return (
    <section id={id} className="helpTopicGroup" data-chapter={id} aria-label={label}>
      <div className="guideChapter">
        <header className="guideChapter-head" data-reveal="">
          <span aria-hidden="true">{HELP_TOPICS.findIndex((topic) => topic.id === id) + 1}</span>
          <h2 className="helpGroupTitle">{title}</h2>
        </header>
        {children}
      </div>
    </section>
  )
}

// The shell scrolls inside <main>, so deep links (/help#faq) are scrolled to
// here after the route renders instead of relying on the browser.
function useHashScroll() {
  const { hash } = useLocation()
  useEffect(() => {
    const id = hash.slice(1)
    if (!HELP_TOPICS.some(topic => topic.id === id)) return
    const target = document.getElementById(id)
    if (!target) return
    const reduceMotion = document.documentElement.dataset.motionReduced === "true"
      || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView?.({ behavior: reduceMotion ? "auto" : "smooth", block: "start" })
  }, [hash])
}

export default function HelpPage() {
  const sceneRef = useRef(null)
  useRevealOnScroll(sceneRef)
  useHashScroll()
  return (
    <div ref={sceneRef} className="pageCenter stagePage helpPageScene">
      <HelpPoster>
        <PageHeader title="Field Guide" id="help-poster-heading" />
      </HelpPoster>
      <section className="guideChapters" aria-label="Field guide rulebook">
        <Chapter id="start" label="Start here" title="First Round">
          <HelpRoundStrip />
          <Rulebook label="Round flow">
            <HelpQuickStartSection cards={QUICKSTART_CARDS} />
            <HelpFlowSection title="Round Flow" steps={ROUND_FLOW_STEPS} />
          </Rulebook>
        </Chapter>

        <Chapter id="core" label="Core gameplay systems" title="Core Gameplay">
          <HelpRuleCards />
          <h3 className="guideSubhead">Power keys 1 · 2 · 3</h3>
          <HelpPowerupCards />
          <Rulebook label="Gameplay">
            <div className="helpGrid">
              <HelpTableSection title="Controls" columns={["Action", "Input"]} rows={CONTROLS_ROWS} />
              <div>
                <HelpListSection title="Armory loadouts" items={LOADOUT_POINTS} />
                <nav className="helpArmoryLinks" aria-label="Jump to Armory">
                  {ARMORY_DEEP_LINKS.map((link) => (
                    <Link key={link.to} className="helpArmoryLink" to={link.to}>
                      {link.label}
                    </Link>
                  ))}
                </nav>
              </div>
            </div>

            <HelpTableSection
              title="Scoring and Combo"
              columns={["Scoring Rule", "How It Works"]}
              rows={SCORING_ROWS}
            />

            <div className="helpGrid">
              <HelpTableSection
                title="Powers"
                columns={["Power", "Unlock", "Charge Rate", "Effect"]}
                rows={POWERUP_ROWS}
                note="Powers require a charge and only work during a live round."
              />
              <HelpListSection title="Power rules" items={POWERUP_RULES_POINTS} />
            </div>
          </Rulebook>
        </Chapter>

        <Chapter id="modes" label="Modes and ranked rules" title="Modes and Ranked">
          <HelpModeCards />
          <HelpRankTiersSection tiers={RANK_TIER_ROWS} />
          <Rulebook label="Mode and rank">
            <div className="helpGrid">
              <HelpListSection title="Modes Explained" items={MODE_EXPLANATION_POINTS} />
              <HelpTableSection
                title="Mode Rules"
                columns={["Mode", "Timer", "Miss Penalty", "Coin Rate", "XP", "Rank"]}
                note="Base rules before passive parts and active powers modify gameplay."
                rows={DIFFICULTY_ROWS}
              />
            </div>
            <div className="helpGrid">
              <HelpListSection title="Rank and Rating Rules" items={RANK_RULES_POINTS} />
            </div>
            <HelpTableSection
              title="Mode Tuning"
              columns={["Mode", "Initial Size", "Min Size", "Shrink Factor", "Combo Step", "Max Time Buffer"]}
              rows={MODE_TUNING_ROWS}
              note="Advanced reference: these values explain why each mode feels different once you already know the basics."
            />
          </Rulebook>
        </Chapter>

        <Chapter id="progression" label="Progression and economy" title="Progression and Economy">
          <HelpProgressionCards />
          <Rulebook label="Progression">
            <div className="helpGrid">
              <HelpListSection title="Progression Math" items={PROGRESSION_POINTS} />
              <HelpListSection title="Shop and Cosmetics" items={SHOP_POINTS} />
            </div>
            <div className="helpGrid">
              <HelpListSection title="Performance Tips" items={PERFORMANCE_TIPS} />
              <HelpListSection title="Data and Storage" items={DATA_SYSTEM_POINTS} />
            </div>
          </Rulebook>
        </Chapter>

        <Chapter id="account" label="Account, tracking, and navigation" title="Account, Tracking, and Navigation">
          <HelpAccountCards />
          <Rulebook label="Account and tracking">
            <div className="helpGrid">
              <HelpTableSection
                title="Account Access"
                columns={["Task", "How It Works"]}
                rows={ACCOUNT_ROWS}
              />
              <HelpTableSection
                title="Navigation"
                columns={["Page", "What You Use It For"]}
                rows={NAVIGATION_ROWS}
              />
            </div>
            <div className="helpGrid">
              <HelpListSection title="Profile and Achievements" items={PROFILE_POINTS} />
              <HelpListSection title="History and Ladder" items={TRACKING_POINTS} />
            </div>
          </Rulebook>
        </Chapter>

        <Chapter id="faq" label="Frequently asked questions" title="FAQ">
          <HelpFaqSection faqItems={FAQ_ITEMS} />
          <Link className="guideSupport" to="/support">Report a player, mute duels or manage your account</Link>
        </Chapter>
      </section>
    </div>
  )
}
