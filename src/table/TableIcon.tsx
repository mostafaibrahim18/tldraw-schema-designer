const ICONS: Record<string, { color: string; d: string }> = {
  airports: {
    color: 'green',
    d: 'M 8 14 C 8 14 12.5 10 12.5 6.5 A 4.5 4.5 0 0 0 3.5 6.5 C 3.5 10 8 14 8 14 Z M 8 8 A 1.5 1.5 0 0 0 8 5 A 1.5 1.5 0 0 0 8 8',
  },
  aircraft: {
    color: 'slate',
    d: 'M 8 2 C 9 2 9.2 3.5 9.2 4.5 V 6.5 L 14 9.5 V 11 L 9.2 9.7 V 12 L 10.8 13.2 V 14 L 8 13.4 L 5.2 14 V 13.2 L 6.8 12 V 9.7 L 2 11 V 9.5 L 6.8 6.5 V 4.5 C 6.8 3.5 7 2 8 2 Z',
  },
  flights: {
    color: 'blue',
    d: 'M 3.5 13.5 A 1.5 1.5 0 0 0 3.5 10.5 A 1.5 1.5 0 0 0 3.5 13.5 M 12.5 5.5 A 1.5 1.5 0 0 0 12.5 2.5 A 1.5 1.5 0 0 0 12.5 5.5 M 3.5 8 C 3.5 5 6 4 8.5 4 M 12.5 8 C 12.5 11 10 12 7.5 12',
  },
  passengers: {
    color: 'violet',
    d: 'M 8 7.5 A 2.6 2.6 0 0 0 8 2.3 A 2.6 2.6 0 0 0 8 7.5 M 3 13.5 C 3 11 5 10 8 10 C 11 10 13 11 13 13.5',
  },
  bookings: {
    color: 'amber',
    d: 'M 2 4.5 H 14 V 6.7 A 1.4 1.4 0 0 0 14 9.3 V 11.5 H 2 V 9.3 A 1.4 1.4 0 0 0 2 6.7 Z M 9.8 6.6 V 9.4',
  },
  bags: {
    color: 'pink',
    d: 'M 3 5.5 H 13 V 13 H 3 Z M 6 5.5 V 3 H 10 V 5.5 M 5.8 8 V 10.5 M 10.2 8 V 10.5',
  },
}
const DEFAULT_ICON = { color: 'slate', d: 'M 2.5 3.5 H 13.5 V 12.5 H 2.5 Z M 2.5 6.5 H 13.5 M 6.5 6.5 V 12.5' }

/** An icon for the sample's tables. Any other table gets a plain one. */
export function TableIcon({ name }: { name: string }) {
  const { color, d } = ICONS[name] ?? DEFAULT_ICON
  return (
    <span className={`table-icon icon-${color}`}>
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
        <path d={d} />
      </svg>
    </span>
  )
}
