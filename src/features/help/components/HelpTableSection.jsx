export default function HelpTableSection({ title, columns, rows, note }) {
  return (
    <section className="helpBlock helpTableSection">
      <h2 className="cardH2">{title}</h2>
      {note ? <p className="muted">{note}</p> : null}
      <table aria-label={title} className="table helpTable">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`${title}-${rowIndex}`}>
              {row.map((cell, cellIndex) => (
                <td key={`${title}-${rowIndex}-${cellIndex}`}>
                  <span className="helpCellLabel" aria-hidden="true">{columns[cellIndex]}</span>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
