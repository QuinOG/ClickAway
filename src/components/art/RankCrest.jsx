import { getRankAppearanceId, getRankImageSrc } from "../../utils/rankUtils.js"
import "./rankCrest.css"

const metal = {
  bronze: ["#ffc789", "#d87232"], silver: ["#f4ffff", "#8292be"],
  gold: ["#fff09a", "#ffae06"], platinum: ["#bafffb", "#15cab9"],
  diamond: ["#defcff", "#699aff"],
}

export default function RankCrest({ rank, className = "", size, title }) {
  const label = rank?.tierLabel ?? rank
  const colors = metal[getRankAppearanceId(rank)]
  const division = colors && / (III|II|I)$/.exec(label)?.[1]
  const crowned = division === "III"

  return (
    <span className={"rankCrestArt " + className} data-division={division} title={title}
      style={size ? { "--crest-size": size + "px" } : undefined} aria-hidden="true">
      {(crowned || division === "II") && (
        <svg viewBox="0 0 100 100" fill={colors[1]} stroke="#11091e" strokeWidth="2.4" strokeLinejoin="round">
          {[false, true].map(reverse => (
            <g key={String(reverse)} transform={reverse ? "translate(100 0) scale(-1 1)" : undefined}>
              {crowned && <path d="M25 38 2 16 6 37 23 52Z" />}
              <path d="M24 49 2 35 7 52 12 54 10 60 16 62 15 67 30 73 24 60Z" />
              <path d="M5 39 22 50 23 56 8 50Z M13 57 24 62 25 65 13 60Z" fill={colors[0]} stroke="none" />
              {crowned && <path d="M4 21 22 38 22 43 6 29Z" fill={colors[0]} stroke="none" />}
            </g>
          ))}
        </svg>
      )}
      <img src={getRankImageSrc(rank) || "/art/ranks/unranked.png"} alt="" decoding="async" draggable={false} />
      {crowned && (
        <svg viewBox="0 0 100 100" fill={colors[1]} stroke="#11091e" strokeWidth="2.4" strokeLinejoin="round">
          <path d="M30 7 42 14 50 2 58 14 70 7 65 25Q50 20 35 25Z" />
          <path d="M33 11 42 16 50 5 58 16 67 11 65 17Q50 14 35 17Z" fill={colors[0]} stroke="none" />
          <path d="M50 10 55 16 50 22 45 16Z" fill="#ff297e" strokeWidth="1.5" />
        </svg>
      )}
    </span>
  )
}

export function RankEndpoints({ rank, children }) {
  if (!getRankImageSrc(rank) || !getRankImageSrc(rank.nextTierLabel) || rank.isTopRank) return children
  return (
    <div className="rankEndpoints">
      <RankCrest rank={rank} title={rank.tierLabel} />
      {children}
      <RankCrest rank={rank.nextTierLabel} title={rank.nextTierLabel} />
    </div>
  )
}
