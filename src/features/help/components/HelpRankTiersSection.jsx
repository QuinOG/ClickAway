import { getRankImageSrc } from "../../../utils/rankUtils.js"

// The tiers stand on a staircase, lowest rank first.
export default function HelpRankTiersSection({ tiers = [] }) {
  return (
    <section className="guideRanks">
      <header>
        <h2 className="guideSubhead">Ranked Tiers</h2>
        <p>Each major rank contains divisions I through III, except Deadeye.</p>
      </header>
      <div className="guideStairs" data-reveal="">
        {tiers.map((tier, index) => (
          <article key={tier.id} className="guideStep" data-tier={tier.id} style={{ "--i": index }} aria-label={`${tier.label} ${tier.mmrRange}`}>
            <img src={getRankImageSrc(tier.id)} alt="" width="128" height="128" loading="lazy" decoding="async" />
            <div>
              <p className="guideStep-name">{tier.label}</p>
              <p className="guideStep-range">{tier.mmrRange}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
