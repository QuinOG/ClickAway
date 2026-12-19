import { test, expect } from '@playwright/test'
import { AUTHENTICATED_ROUTES, gotoRoute, prepareDeterministicPage, sessionFixture } from './fixtures.js'

for (const [width, height] of [[1919, 911], [1366, 768], [1280, 720], [390, 844], [320, 640]]) {
  test(`guest signup ticket stays reachable after validation at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await prepareDeterministicPage(page)
    await page.route('**/api/auth/me', request => request.fulfill({ json: {
      ...sessionFixture, user: { id: 9, role: 'guest', username: 'Guest' },
    } }))
    await page.goto('/signup')
    await expect(page.locator('.guestAuthNote')).toBeVisible()
    await page.getByLabel('Username', { exact: true }).focus()
    await page.keyboard.press('Tab')
    await expect(page.getByText('Choose a username.', { exact: true })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const footer = page.locator('.authStubFooter')
    if (width < 760) await footer.scrollIntoViewIfNeeded()
    await expect(footer).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

function clippedText(el) {
  const range = document.createRange()
  range.selectNodeContents(el)
  const text = range.getBoundingClientRect()
  const cuts = []
  for (let node = el; node; node = node.parentElement) {
    const style = getComputedStyle(node)
    if (/(auto|scroll)/.test(style.overflowX + style.overflowY)) break
    const box = node.getBoundingClientRect()
    if (/(hidden|clip)/.test(style.overflowX) && (text.left < box.left - 2 || text.right > box.right + 2)) cuts.push(node.className)
    if (/(hidden|clip)/.test(style.overflowY) && (text.top < box.top - 2 || text.bottom > box.bottom + 2)) cuts.push(node.className)
  }
  return cuts
}

for (const [width, height] of [[320, 640], [360, 740], [390, 844], [1280, 800]]) {
  test(`header wordmark is readable at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await prepareDeterministicPage(page)
    await gotoRoute(page, AUTHENTICATED_ROUTES[0])
    const brand = page.locator('.topbar .brand')
    await expect(brand).toHaveCSS('font-family', /Russo One/)
    await expect(page.locator('.topbar .brandLogoImage')).toHaveAttribute('src', '/brand/bit-shift.svg')
    await expect(brand).toBeVisible()
    const wordmark = await brand.boundingBox()
    const chip = await page.locator('.shellIdentityButton').boundingBox()
    expect(wordmark.x + wordmark.width).toBeLessThanOrEqual(chip.x)
    const clipping = await brand.evaluate(clippedText)
    const phase = process.env.CLIPPING_SHOTS
    if (phase && width === 360) await page.screenshot({ path: `docs/feature-improvement/shots/cleanup/${phase}-phone-branding.png` })
    if (phase && width === 1280) await page.screenshot({ path: `test-results/${phase}-desktop-branding.png` })
    expect(clipping).toEqual([])
    if (width < 400) {
      const brief = page.locator('.a2Pick.isOn .a2PickCopy')
      await brief.scrollIntoViewIfNeeded()
      if (process.env.LOBBY_SHOTS && width === 320) await page.screenshot({ path: `docs/feature-improvement/shots/cleanup/${process.env.LOBBY_SHOTS}-phone-lobby.png` })
      for (const label of await brief.locator('.a2PickName, .a2PickRule, .a2PickInfo').all()) expect(await label.evaluate(clippedText)).toEqual([])
    }
  })
}

for (const [width, height] of [[320, 640], [360, 740], [390, 844], [1280, 800]]) {
  for (const area of ['armory', 'round']) {
    test(`${area} text fits at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await prepareDeterministicPage(page)
      await gotoRoute(page, AUTHENTICATED_ROUTES.find(route => route.id === (area === 'round' ? 'play' : area)))
      if (area === 'round') {
        await page.clock.install()
        await page.locator('.a2Start').click()
        await page.clock.runFor(3900)
        for (let i = 0; i < 8; i++) await page.locator('.arena .bigCircleButton').first().click({ force: true })
      }
      if (area === 'armory') await page.getByRole('button', { name: /^Anchor,/ }).click()
      const target = page.locator(area === 'round' ? '.gameHud' : '.armoryBuildSummary')
      await target.scrollIntoViewIfNeeded()
      const phase = process.env.CLIPPING_SHOTS
      if (phase && width === 360) await page.screenshot({ path: `docs/feature-improvement/shots/cleanup/${phase}-phone-${area}.png` })
      if (phase && width === 320) await page.screenshot({ path: `docs/feature-improvement/shots/cleanup/${phase}-phone-${area}-320.png` })
      if (area === 'armory') {
        const install = target.getByRole('button', { name: /^Install Anchor$/ })
        await expect(install).toBeVisible()
        expect(await install.evaluate(clippedText)).toEqual([])
        await page.getByRole('button', { name: /^Flashpoint,/ }).click()
        const locked = target.getByRole('button', { name: /^Unlocks at Level 21$/ })
        await expect(locked).toBeDisabled()
        expect(await locked.evaluate(clippedText)).toEqual([])
      } else {
        const labels = page.locator('.hudStreakLabel, .hudStreakValue')
        await expect(labels.first()).toBeVisible()
        for (const label of await labels.all()) expect(await label.evaluate(clippedText)).toEqual([])
      }
    })
  }
}
