const PORTRAITS = ["goggles", "headset", "helmet", "hood", "knight"]

// Players ask, the guide answers: each pair is a speech bubble.
export default function HelpFaqSection({ faqItems }) {
  return (
    <div className="faqList">
      {faqItems.map((item, index) => (
        <div key={item.question} className="faqItem" data-reveal="">
          <img src={`/art/portraits/${PORTRAITS[index % PORTRAITS.length]}.png`} alt="" width="384" height="384" loading="lazy" decoding="async" />
          <div className="faqBubble">
            <p className="faqQuestion">{item.question}</p>
            <p className="faqAnswer">{item.answer}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
