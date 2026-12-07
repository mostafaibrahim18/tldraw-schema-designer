/** A count you can open to see the details. */
export function Warnings({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <details className="sql-warnings">
      <summary>
        {items.length} {title}
      </summary>
      <ul>
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </details>
  )
}
