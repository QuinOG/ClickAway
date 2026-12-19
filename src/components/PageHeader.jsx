export default function PageHeader({ title, id, className = "", children }) {
  return (
    <header className={("arcadeHeader " + className).trim()}>
      <h1 id={id}>{title}</h1>
      {children}
    </header>
  )
}
