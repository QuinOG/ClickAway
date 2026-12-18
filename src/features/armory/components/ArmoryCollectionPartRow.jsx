import { PartEmblem } from "../../../components/art/GameIcons.jsx"

/**
 * A build's three installed parts as a row of art tiles, each tinted by its
 * slot (tempo cyan, streak pink, power orange). Shared by the compare bench
 * and the spec sheet.
 */
export default function ArmoryCollectionPartRow({ moduleStack = [], size = 72, label = "Installed parts" }) {
  return (
    <ul className="acxPartRow" aria-label={label}>
      {moduleStack.map((module) => (
        <li key={module.slotId} className={`acxPartTile tone-${module.slotId}`}>
          <span className="acxPartArt" aria-hidden="true">
            <PartEmblem partId={module.moduleId} slotId={module.slotId} size={size} />
          </span>
          <span className="acxPartSlot">{module.slotLabel}</span>
          <strong className="acxPartName">{module.label}</strong>
        </li>
      ))}
    </ul>
  )
}
