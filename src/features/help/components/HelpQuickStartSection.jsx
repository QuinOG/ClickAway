export default function HelpQuickStartSection({ cards = [] }) {
  return (
    <section className="helpBlock" aria-label="Quick Start">
      <h2 className="cardH2">Quick Start</h2>
      <p className="quickStartLead">Four things to know before your first run.</p>
      <div className="quickStartSummaryGrid">
        {cards.map((card) => (
          <article key={card.title} className="quickStartCard">
            <p className="quickStartCardEyebrow" aria-hidden="true">{card.eyebrow}</p>
            <h3 className="quickStartCardTitle">{card.title}</h3>
            <p className="quickStartCardBody">{card.body}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
