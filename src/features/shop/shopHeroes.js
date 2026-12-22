// Cutout characters with an empty hand. The held item is drawn separately, so
// skins without a cutout of their own share the closest character.
const HERO_BY_SKIN = {
  skin_button: "button",
  skin_neon: "neon",
  skin_fireball: "fireball",
  skin_cd: "cd",
  skin_earth: "earth",
  skin_melon: "melon",
  skin_moon: "disco",
  skin_wheel: "poolball",
  skin_xboxbutton: "bubble",
  skin_coin: "coin",
  skin_donut: "donut",
  skin_bubble: "bubble",
  skin_tennis: "coin",
  skin_eye: "donut",
  skin_disco: "disco",
  skin_poolball: "poolball",
}

export function getShopHero(item) {
  const name = HERO_BY_SKIN[item?.id] ?? "button"
  return {
    bodySrc: `/art/shop/hero/${name}.webp`,
    // Fireball's cutout holds a flame larger than the round skin.
    heldSrc: name === "fireball" ? "/art/shop/hero/flame.webp" : null,
  }
}
