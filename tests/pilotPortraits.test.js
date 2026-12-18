import test from "node:test"
import assert from "node:assert/strict"

import { getEquippedShopItem } from "../src/app/appAccountStateHelpers.js"
import {
  PILOT_PORTRAIT_ITEM_ID,
  PILOT_PORTRAIT_ITEMS,
  SHOP_ITEMS,
  SHOP_ITEMS_BY_ID,
  isShopShelfItem,
} from "../src/constants/shopCatalog.js"
import {
  PILOT_PORTRAIT_KEYS,
  getDefaultPilotPortraitKey,
} from "../src/constants/pilotPortraits.js"
import { getMappedShopItemById } from "../server/serverShopCatalogIdMappings.js"

test("each of the five pilots is a free built-in profile image", () => {
  assert.deepEqual(PILOT_PORTRAIT_ITEMS.map((item) => item.pilotPortrait), PILOT_PORTRAIT_KEYS)
  for (const item of PILOT_PORTRAIT_ITEMS) {
    assert.equal(item.id, `profile_pilot_${item.pilotPortrait}`)
    assert.equal(item.type, "profile_image")
    assert.equal(item.cost, 0)
    assert.equal(item.builtIn, true)
    assert.equal(item.pilotVariantOf, PILOT_PORTRAIT_ITEM_ID)
    assert.equal(isShopShelfItem(item), false)

    const mapped = getMappedShopItemById(item.id)
    assert.equal(mapped.builtIn, true)
    assert.equal(mapped.cost, 0)
    assert.equal(mapped.collectionType, "profile_theme")
  }
})

test("Pilot Portrait and the named characters keep their ids, prices and database ids", () => {
  const expected = {
    profile_default: [0, 1],
    profile_racoon: [100, 2],
    profile_lock: [100, 3],
    profile_heart: [100, 4],
    profile_ghost: [100, 5],
    profile_grape: [100, 6],
    profile_flashlight: [100, 7],
  }
  for (const [id, [cost, dbItemId]] of Object.entries(expected)) {
    assert.equal(SHOP_ITEMS_BY_ID[id].cost, cost, id)
    assert.equal(getMappedShopItemById(id).dbItemId, dbItemId, id)
    assert.equal(isShopShelfItem(SHOP_ITEMS_BY_ID[id]), true, id)
  }
  assert.equal(SHOP_ITEMS_BY_ID.profile_default.name, "Pilot Portrait")
  assert.equal(SHOP_ITEMS_BY_ID.profile_default.pilotPortrait, undefined)
  assert.equal(SHOP_ITEMS.filter(isShopShelfItem).length, 27)
})

test("an account without a picked pilot defaults to Knight", () => {
  assert.equal(getDefaultPilotPortraitKey("Player"), "knight")
  assert.equal(getDefaultPilotPortraitKey("quin_test"), "knight")
  assert.equal(getDefaultPilotPortraitKey("unknown-player"), "knight")
  // Named demo rivals retain their deliberately assigned pilots.
  assert.equal(getDefaultPilotPortraitKey("nova"), "helmet")
  assert.equal(getDefaultPilotPortraitKey("Vector"), "headset")
})

test("the equipped profile image falls back to Pilot Portrait for unknown or wrong-type ids", () => {
  assert.equal(getEquippedShopItem("profile_pilot_goggles", "profile_default").pilotPortrait, "goggles")
  assert.equal(getEquippedShopItem("profile_missing", "profile_default").id, "profile_default")
  assert.equal(getEquippedShopItem("skin_neon", "profile_default").id, "profile_default")
  assert.equal(getEquippedShopItem("toString", "profile_default").id, "profile_default")
})
