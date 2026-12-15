import { CATEGORY_LABELS, compactINR, formatINR, monthLabel } from '../lib/format.js'

const niceMax = (v) => {
  if (v <= 0) return 1000
  const p = 10 ** Math.floor(Math.log10(v))
  const n = v / p
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10
  return step * p
}

/** Money in vs money out per month, as paired bars. */
export function InOutChart({ months }) {
  const max = niceMax(Math.max(...months.map((m) => Math.max(m.in, m.out)), 0))
  const ticks = [max, max / 2, 0]
  return (
    <figure className="chart" aria-label="Money in and out, last 6 months">
      <div className="chart-legend" aria-hidden="true">
        <span><i className="key key-in" /> In</span>
        <span><i className="key key-out" /> Out</span>
      </div>
      <div className="bars-wrap">
        <div className="axis" aria-hidden="true">{ticks.map((t) => <span key={t}>{compactINR(t)}</span>)}</div>
        <div className="bars">
          {months.map((m) => (
            <div className="bar-group" key={m.month}>
              <div className="bar-pair">
                <span className="bar bar-in" style={{ height: `${(m.in / max) * 100}%` }} title={`${monthLabel(m.month, true)} in: ${formatINR(m.in)}`} />
                <span className="bar bar-out" style={{ height: `${(m.out / max) * 100}%` }} title={`${monthLabel(m.month, true)} out: ${formatINR(m.out)}`} />
              </div>
              <span className="bar-label">{monthLabel(m.month)}</span>
            </div>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>Money in and out by month</caption>
        <thead><tr><th>Month</th><th>In</th><th>Out</th></tr></thead>
        <tbody>{months.map((m) => <tr key={m.month}><td>{monthLabel(m.month, true)}</td><td>{formatINR(m.in)}</td><td>{formatINR(m.out)}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

const CAT_COLOR = { RENT: 'c1', FOOD: 'c2', BILLS: 'c3', SHOPPING: 'c4', TRAVEL: 'c5', ENTERTAINMENT: 'c6', OTHER: 'c7' }

/** This month's spending by category: a donut plus labelled bars. */
export function CategoryBreakdown({ categories }) {
  const total = categories.reduce((s, c) => s + c.amount, 0)
  const R = 42
  const C = 2 * Math.PI * R
  let offset = 0
  return (
    <div className="cat-wrap">
      <svg viewBox="0 0 120 120" className="donut" role="img" aria-label={`Spent this month: ${formatINR(total)}`}>
        <circle cx="60" cy="60" r={R} className="donut-track" />
        {categories.map((c) => {
          const len = total ? (c.amount / total) * C : 0
          const el = (
            <circle key={c.category} cx="60" cy="60" r={R} className={`donut-seg ${CAT_COLOR[c.category] || 'c7'}`}
              strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)" />
          )
          offset += len
          return el
        })}
        <text x="60" y="56" textAnchor="middle" className="donut-cap">Spent</text>
        <text x="60" y="73" textAnchor="middle" className="donut-val">{compactINR(total)}</text>
      </svg>
      <ul className="cat-list">
        {categories.map((c) => (
          <li key={c.category}>
            <div className="cat-row">
              <span><i className={`key ${CAT_COLOR[c.category] || 'c7'}`} /> {CATEGORY_LABELS[c.category] || c.category}</span>
              <span className="money">{formatINR(c.amount, { whole: c.amount >= 1000 })}</span>
            </div>
            <div className="meter" aria-hidden="true"><span className={CAT_COLOR[c.category] || 'c7'} style={{ width: `${total ? (c.amount / total) * 100 : 0}%` }} /></div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Admin: volume per day for the last 7 days. */
export function VolumeChart({ days }) {
  const max = niceMax(Math.max(...days.map((d) => d.volume), 0))
  return (
    <figure className="chart" aria-label="Volume, last 7 days">
      <div className="bars-wrap">
        <div className="axis" aria-hidden="true">{[max, max / 2, 0].map((t) => <span key={t}>{compactINR(t)}</span>)}</div>
        <div className="bars">
          {days.map((d) => {
            const date = new Date(`${d.date}T00:00:00`)
            return (
              <div className="bar-group" key={d.date}>
                <div className="bar-pair">
                  <span className="bar bar-in wide" style={{ height: `${(d.volume / max) * 100}%` }} title={`${d.date}: ${formatINR(d.volume)} in ${d.count} transactions`} />
                </div>
                <span className="bar-label">{date.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
              </div>
            )
          })}
        </div>
      </div>
      <table className="sr-only">
        <caption>Volume by day</caption>
        <thead><tr><th>Date</th><th>Volume</th><th>Count</th></tr></thead>
        <tbody>{days.map((d) => <tr key={d.date}><td>{d.date}</td><td>{formatINR(d.volume)}</td><td>{d.count}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}
