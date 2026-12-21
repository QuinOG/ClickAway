// Every mode's lobby fits phones and tablets: its extra panel (Casual record,
// Ranked status, Practice drills) sits in the content column at full width. Start
// stays pinned above the dock, so once scrolled to the end the panel, power-ups,
// loadouts, daily goal and Start don't overlap. The double-XP tag hangs on
// Start's top edge without covering its label.
// Ranked's panel used to be squeezed into the empty stage column and Practice's
// drawer to a 2px-tall row, hiding the drills.
import { expect, test } from "@playwright/test"
import { AUTHENTICATED_ROUTES, gotoRoute, installApiMocks } from "./fixtures.js"

const PANEL_BY_MODE = { Casual: ".a2Record", Ranked: ".a2Ranked", Practice: ".a2Practice" }

for (const [width, height] of [[390, 844], [360, 640], [820, 1180]]) {
  for (const mode of Object.keys(PANEL_BY_MODE)) {
    test(`${mode} lobby fits ${width}x${height}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" })
      const page = await context.newPage()
      await installApiMocks(page)
      await gotoRoute(page, AUTHENTICATED_ROUTES.find((route) => route.id === "play"))
      await page.locator(".a2Pick", { hasText: mode }).first().click()
      await expect(page.locator(PANEL_BY_MODE[mode])).toBeVisible()

      await page.locator(".a2Goal").evaluate((element) => {
        for (let node = element.parentElement; node; node = node.parentElement) node.scrollTop = node.scrollHeight
      })
      const layout = await page.evaluate((panelSelector) => {
        const box = (selector) => {
          const element = document.querySelector(selector)
          if (!element || getComputedStyle(element).display === "none") return null
          const rect = element.getBoundingClientRect()
          // Compare layout widths before the Start button's decorative skew.
          return { top: rect.top, bottom: rect.bottom, left: rect.left, width: element.offsetWidth }
        }
        return {
          panel: box(panelSelector),
          start: box(".a2Start"),
          stack: [box(panelSelector), box(".a2Powers"), box(".a2Loadouts"), box(".a2Goal"), box(".a2Start")],
          boost: box(".a2Boost"),
          startLabel: box(".a2Start span"),
          pageWidth: document.documentElement.scrollWidth,
        }
      }, PANEL_BY_MODE[mode])

      expect(layout.pageWidth).toBeLessThanOrEqual(width)
      expect(layout.stack.every(Boolean)).toBe(true)
      if (mode !== "Practice") expect(layout.boost.bottom).toBeLessThanOrEqual(layout.startLabel.top + 1)
      const panel = layout.panel
      expect(panel.width).toBeGreaterThanOrEqual(layout.start.width - 4)
      expect(Math.abs(panel.left - layout.start.left)).toBeLessThanOrEqual(4)
      for (let index = 1; index < layout.stack.length; index += 1) {
        expect(layout.stack[index].top).toBeGreaterThanOrEqual(layout.stack[index - 1].bottom - 1)
      }
      await context.close()
    })
  }
}

// Laptop screens: Start is in view and clickable without scrolling, in every
// mode. It used to sit up to 144px below the fold at 1280x720 with Ranked.
for (const [width, height] of [[1280, 720], [1366, 768], [1024, 768], [1280, 800], [1440, 900]]) {
  for (const mode of Object.keys(PANEL_BY_MODE)) {
    test(`${mode} Start is in view at ${width}x${height}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" })
      const page = await context.newPage()
      await installApiMocks(page)
      await gotoRoute(page, AUTHENTICATED_ROUTES.find((route) => route.id === "play"))
      await page.locator(".a2Pick", { hasText: mode }).first().click()
      const start = page.locator(".a2Start")
      const box = await start.boundingBox()
      expect(box.y + box.height).toBeLessThanOrEqual(height)
      const isOnTop = await start.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2))
      })
      expect(isOnTop).toBe(true)
      await context.close()
    })
  }
}

// Short phones: the lobby scrolls above the fixed mobile dock. Start sits fully
// above the dock and is clickable on first load in every mode, still after the
// mode panel. At 320x640 Start Casual spanned y565-629 while the dock began at 576.
for (const [width, height] of [[320, 640], [375, 667]]) {
  for (const mode of Object.keys(PANEL_BY_MODE)) {
    test(`${mode} Start clears the dock at ${width}x${height}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" })
      const page = await context.newPage()
      await installApiMocks(page)
      await gotoRoute(page, AUTHENTICATED_ROUTES.find((route) => route.id === "play"))
      await page.locator(".a2Pick", { hasText: mode }).first().click()
      await expect(page.locator(PANEL_BY_MODE[mode])).toBeVisible()

      const layout = await page.evaluate((panelSelector) => {
        const start = document.querySelector(".a2Start").getBoundingClientRect()
        const centerHit = document.elementFromPoint(start.left + start.width / 2, start.top + start.height / 2)
        return {
          start: { top: start.top, bottom: start.bottom },
          dockTop: document.querySelector(".mobileDock").getBoundingClientRect().top,
          panelBottom: document.querySelector(panelSelector).getBoundingClientRect().bottom,
          isOnTop: document.querySelector(".a2Start").contains(centerHit),
        }
      }, PANEL_BY_MODE[mode])

      expect(layout.start.bottom).toBeLessThanOrEqual(layout.dockTop)
      expect(layout.start.top).toBeGreaterThanOrEqual(layout.panelBottom - 1)
      expect(layout.isOnTop).toBe(true)
      await context.close()
    })
  }
}
