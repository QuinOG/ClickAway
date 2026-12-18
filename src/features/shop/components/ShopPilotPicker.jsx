import PlayerPortrait from "../../../components/art/PlayerPortrait.jsx"
import { PILOT_PORTRAIT_ITEMS } from "../../../constants/shopCatalog.js"
import "../pilotPicker.css"

function getShortName(item) {
  return item.name.replace(/\s+Pilot$/, "")
}

/*
 * The five free pilots inside the Pilot Portrait card. Pressing one previews it
 * on the poster, where Equip saves it to the account.
 */
export default function ShopPilotPicker({
  selectedItemId = "",
  equippedProfileImageId = "",
  onSelect,
}) {
  return (
    <div className="pilotPicker" role="group" aria-labelledby="pilot-picker-title" data-shop-pilot-picker="true">
      <p className="pilotPickerTitle" id="pilot-picker-title">
        Pick your pilot <span>Free</span>
      </p>
      <div className="pilotPickerTiles">
        {PILOT_PORTRAIT_ITEMS.map((item) => {
          const isSelected = item.id === selectedItemId
          const isEquipped = item.id === equippedProfileImageId
          const className = [
            "pilotPickerTile",
            isSelected ? "isChosen" : "",
            isEquipped ? "isEquipped" : "",
          ].filter(Boolean).join(" ")
          return (
            <button
              key={item.id}
              type="button"
              className={className}
              aria-pressed={isSelected}
              aria-label={`Preview ${item.name}${isEquipped ? ", equipped" : ""}`}
              data-shop-item-id={item.id}
              data-shop-state={isEquipped ? "equipped" : "owned"}
              data-selected={isSelected ? "true" : "false"}
              onClick={(event) => onSelect?.(item, event.currentTarget)}
            >
              <PlayerPortrait portrait={item.pilotPortrait} size={96} className="pilotPickerArt" />
              <span className="pilotPickerName">{getShortName(item)}</span>
              {isEquipped ? <em className="pilotPickerBadge" aria-hidden="true">✓</em> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
