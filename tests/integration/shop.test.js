// R3 and R5: coins move only through server rules, exactly once per purchase.
import { after, before, test } from "node:test"
import assert from "node:assert/strict"

import { startTestServer } from "./helpers/testServer.js"

const SKIN = "skin_neon" // costs 100
const PROFILE = "profile_racoon" // costs 100

test("achievement cosmetics follow saved unlocks across sessions and cannot be bought or shared", async () => {
  const player = await ctx.createPlayer({ coins: 2000 })
  const other = await ctx.createPlayer()
  for (const [achievementId, itemId, field] of [
    ["easy-rounds-1", "profile_cat", "equippedProfileImageId"],
    ["master-ranked", "skin_crown", "equippedButtonSkinId"],
  ]) {
    const shop = (user, action) => ctx.request("POST", "/api/shop/" + action, { cookie: user.cookie, body: { itemId } })
    assert.equal((await shop(player, "purchase")).status, 400)
    await ctx.request("PUT", "/api/progress", { cookie: player.cookie, body: {
      unlockedAchievementIds: [achievementId], ownedItemIds: [itemId], [field]: itemId,
    } })
    assert.equal((await shop(player, "equip")).status, 403)
    await ctx.sql("INSERT INTO user_achievement_progress (user_id, achievement_id, unlocked_at) VALUES (?, ?, NOW())", [player.id, achievementId])
    assert.equal(await owns(player, itemId), true)
    assert.equal((await shop(other, "equip")).status, 403)
    assert.equal((await shop(player, "equip")).status, 200)
    const state = await ctx.request("GET", "/api/player/state", { cookie: ctx.cookieFor(player) })
    assert.equal(state.body.progress[field], itemId)
    assert.equal(state.body.progress.ownedItemIds.filter(id => id === itemId).length, 1)
  }
  assert.equal(await coinsOf(player), 2000)
})

let ctx
before(async () => { ctx = await startTestServer() })
after(async () => { await ctx?.close() })

async function coinsOf(user) {
  const [row] = await ctx.sql("SELECT coins FROM users WHERE id = ?", [user.id])
  return Number(row.coins)
}

async function ownedCount(user, itemId) {
  const [row] = await ctx.sql(
    "SELECT count(*) AS n FROM user_collection WHERE user_id = ? AND item_id = ?",
    [user.id, itemId.replace(/^skin_|^profile_|^theme_/, "")],
  )
  return Number(row.n)
}

async function owns(user, itemId) {
  const state = await ctx.request("GET", "/api/player/state", { cookie: user.cookie })
  assert.equal(state.status, 200)
  return JSON.stringify(state.body).includes(`"${itemId}"`)
}

for (const [startCoins, expectedStatus, expectedCoins] of [[99, 400, 99], [100, 200, 0], [101, 200, 1]]) {
  test(`buying a 100-coin skin with ${startCoins} coins`, async () => {
    const player = await ctx.createPlayer({ coins: startCoins })
    const response = await ctx.request("POST", "/api/shop/purchase", { cookie: player.cookie, body: { itemId: SKIN } })
    assert.equal(response.status, expectedStatus, JSON.stringify(response.body))
    assert.equal(await coinsOf(player), expectedCoins)
    assert.equal(await owns(player, SKIN), expectedStatus === 200)
  })
}

test("buying an owned, built-in or unknown item is rejected and costs nothing", async () => {
  const player = await ctx.createPlayer({ coins: 300 })
  assert.equal((await ctx.request("POST", "/api/shop/purchase", { cookie: player.cookie, body: { itemId: SKIN } })).status, 200)
  const cases = [[SKIN, 409], ["skin_button", 400], ["skin_does_not_exist", 400], [undefined, 400]]
  for (const [itemId, status] of cases) {
    const response = await ctx.request("POST", "/api/shop/purchase", { cookie: player.cookie, body: { itemId } })
    assert.equal(response.status, status, `${itemId}: ${JSON.stringify(response.body)}`)
    assert.equal(await coinsOf(player), 200, `${itemId} changed coins`)
  }
})

test("two purchases of the same item at once charge once", async () => {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const player = await ctx.createPlayer({ coins: 500 })
    const results = await Promise.all([1, 2].map(() =>
      ctx.request("POST", "/api/shop/purchase", { cookie: player.cookie, body: { itemId: SKIN } })))
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409], `attempt ${attempt}`)
    assert.equal(await coinsOf(player), 400, `attempt ${attempt}`)
  }
})

test("two different purchases at once can't spend the same coins twice", async () => {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const player = await ctx.createPlayer({ coins: 100 })
    const results = await Promise.all([SKIN, PROFILE].map((itemId) =>
      ctx.request("POST", "/api/shop/purchase", { cookie: player.cookie, body: { itemId } })))
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400], `attempt ${attempt}`)
    assert.equal(await coinsOf(player), 0, `attempt ${attempt}`)
  }
})

test("a player can equip only items they own", async () => {
  const buyer = await ctx.createPlayer({ coins: 100 })
  const other = await ctx.createPlayer({ coins: 0 })
  assert.equal((await ctx.request("POST", "/api/shop/purchase", { cookie: buyer.cookie, body: { itemId: SKIN } })).status, 200)

  assert.equal((await ctx.request("POST", "/api/shop/equip", { cookie: other.cookie, body: { itemId: SKIN } })).status, 403)
  assert.equal((await ctx.request("POST", "/api/shop/equip", { cookie: buyer.cookie, body: { itemId: SKIN } })).status, 200)
  assert.equal((await ctx.request("POST", "/api/shop/equip", { cookie: other.cookie, body: { itemId: "skin_button" } })).status, 200)
})

test("a progress save can't set coins, XP, rank, items or history", async () => {
  const player = await ctx.createPlayer({ coins: 50 })
  const [beforeRow] = await ctx.sql("SELECT coins, xp, mmr FROM users WHERE id = ?", [player.id])
  const response = await ctx.request("PUT", "/api/progress", {
    cookie: player.cookie,
    body: {
      coins: 999999,
      levelXp: 999999,
      xp: 999999,
      rankMmr: 99999,
      ownedItemIds: [SKIN, PROFILE, "theme_forest"],
      roundHistory: [{ score: 9999, modeId: "hard" }],
      unlockedAchievementIds: ["everything"],
      equippedButtonSkinId: SKIN,
    },
  })
  assert.ok(response.status < 500, JSON.stringify(response.body))
  const [afterRow] = await ctx.sql("SELECT coins, xp, mmr FROM users WHERE id = ?", [player.id])
  assert.deepEqual(afterRow, beforeRow)
  assert.equal(await owns(player, PROFILE), false)
  const [{ n }] = await ctx.sql("SELECT count(*) AS n FROM round_history WHERE user_id = ?", [player.id])
  assert.equal(Number(n), 0)
})

async function equippedProfileImageOf(user) {
  const state = await ctx.request("GET", "/api/player/state", { cookie: user.cookie })
  assert.equal(state.status, 200, JSON.stringify(state.body))
  return (state.body.playerState ?? state.body.progress ?? state.body).equippedProfileImageId
}

test("each pilot can be equipped for free and stays equipped", async () => {
  const player = await ctx.createPlayer({ coins: 0 })
  // An account that never picked a pilot keeps Pilot Portrait (its username's pilot).
  assert.equal(await equippedProfileImageOf(player), "profile_default")

  for (const pilot of ["helmet", "goggles", "hood", "knight", "headset"]) {
    const itemId = `profile_pilot_${pilot}`
    const response = await ctx.request("POST", "/api/shop/equip", { cookie: player.cookie, body: { itemId } })
    assert.equal(response.status, 200, `${itemId}: ${JSON.stringify(response.body)}`)
    assert.equal(response.body.progress.equippedProfileImageId, itemId)
    assert.equal(await equippedProfileImageOf(player), itemId)
  }
  assert.equal(await coinsOf(player), 0)

  // Going back to Pilot Portrait returns to the username match.
  assert.equal((await ctx.request("POST", "/api/shop/equip", { cookie: player.cookie, body: { itemId: "profile_default" } })).status, 200)
  assert.equal(await equippedProfileImageOf(player), "profile_default")
})

test("pilots can't be bought, and unknown pilots can't be equipped", async () => {
  const player = await ctx.createPlayer({ coins: 300 })
  const purchase = await ctx.request("POST", "/api/shop/purchase", { cookie: player.cookie, body: { itemId: "profile_pilot_hood" } })
  assert.equal(purchase.status, 400, JSON.stringify(purchase.body))
  assert.equal(await coinsOf(player), 300)

  const unknown = await ctx.request("POST", "/api/shop/equip", { cookie: player.cookie, body: { itemId: "profile_pilot_pirate" } })
  assert.equal(unknown.status, 400, JSON.stringify(unknown.body))
  assert.equal(await equippedProfileImageOf(player), "profile_default")
})

test("a stored pilot id the catalog no longer knows reads back as Pilot Portrait", async () => {
  const player = await ctx.createPlayer()
  await ctx.sql("UPDATE users SET current_profile_theme_id = ? WHERE id = ?", [99, player.id])
  assert.equal(await equippedProfileImageOf(player), "profile_default")
  await ctx.sql("UPDATE users SET current_profile_theme_id = NULL WHERE id = ?", [player.id])
  assert.equal(await equippedProfileImageOf(player), "profile_default")
})
