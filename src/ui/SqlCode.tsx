const TOKENS =
  /(--.*|'(?:[^']|'')*')|\b(create|table|alter|add|drop|rename|column|to|primary|foreign|key|references|not|null|unique|constraint|begin|commit|set|type|using|default)\b|\b(bigint|integer|int|smallint|text|varchar|real|numeric|boolean|date|timestamptz|timestamp|uuid|jsonb?)\b/gi
const CLASSES = ['sql-string', 'sql-keyword', 'sql-type']

/** SQL with colours. It's only for reading, so a regular expression is enough. */
export function SqlCode({ sql }: { sql: string }) {
  const parts = []
  let last = 0
  for (const match of sql.matchAll(TOKENS)) {
    const kind = CLASSES[match.slice(1).findIndex(Boolean)]
    // "type" and "to" can be column names too. Keywords in our SQL are always capitals.
    if (kind === 'sql-keyword' && match[0] !== match[0].toUpperCase()) continue
    if (kind === 'sql-type' && match[0] !== match[0].toLowerCase()) continue
    parts.push(sql.slice(last, match.index))
    parts.push(
      <span key={match.index} className={kind}>
        {match[0]}
      </span>
    )
    last = match.index + match[0].length
  }
  return (
    <code>
      {parts}
      {sql.slice(last)}
    </code>
  )
}
