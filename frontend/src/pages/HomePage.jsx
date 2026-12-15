import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronRight, HandCoins, PieChart, PlusCircle, Send, Snowflake } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApi } from '../lib/hooks.js'
import { useAuth } from '../lib/auth.jsx'
import { formatINR } from '../lib/format.js'
import { Avatar, EmptyState, ErrorState, Skeleton, SkeletonRows } from '../components/ui.jsx'
import { CategoryBreakdown, InOutChart } from '../components/Charts.jsx'
import { TxnDrawer, TxnRow } from '../components/Transactions.jsx'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function BalanceCard({ balance, handle, monthIn, monthOut, wallet }) {
  const used = wallet ? Math.min(100, (wallet.spentToday / wallet.dailyLimit) * 100) : 0
  return (
    <section className="balance-card" aria-label="Wallet balance">
      <div className="bc-head">
        <span className="bc-label">Wallet balance</span>
        {wallet?.status === 'FROZEN' && <span className="pill pill-negative"><Snowflake size={13} aria-hidden="true" /> Frozen</span>}
      </div>
      <p className="bc-amount" data-testid="balance">{formatINR(balance)}</p>
      <div className="bc-row">
        <span className="bc-handle">{handle}</span>
        <span className="bc-month">
          <span title="Money in this month"><ArrowDownLeft size={14} aria-hidden="true" /> {formatINR(monthIn, { whole: true })}</span>
          <span title="Money out this month"><ArrowUpRight size={14} aria-hidden="true" /> {formatINR(monthOut, { whole: true })}</span>
        </span>
      </div>
      {wallet && (
        <div className="bc-limit">
          <div className="bc-limit-row"><span>Daily limit used</span><span>{formatINR(wallet.spentToday, { whole: true })} of {formatINR(wallet.dailyLimit, { whole: true })}</span></div>
          <div className="bc-meter" role="progressbar" aria-label="Daily limit used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used)}><span style={{ width: `${used}%` }} /></div>
        </div>
      )}
    </section>
  )
}

const ACTIONS = [
  { to: '/send', label: 'Send', icon: Send },
  { to: '/add-money', label: 'Add money', icon: PlusCircle },
  { to: '/requests?new=1', label: 'Request', icon: HandCoins },
  { to: '/withdraw', label: 'Withdraw', icon: Banknote },
]

export default function HomePage() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi(() => api.dashboard(), [])
  const [open, setOpen] = useState(null)
  useEffect(() => { refresh() }, [refresh]) // fresh wallet numbers (daily limit used, status)

  return (
    <div className="page home">
      <div className="page-head">
        <div>
          <p className="muted">{greeting()},</p>
          <h1 className="page-title">{user.fullName.split(' ')[0]}</h1>
        </div>
      </div>

      {error && !data ? <ErrorState error={error} onRetry={reload} /> : (
        <>
          <div className="home-top">
            {loading && !data ? <Skeleton height={196} radius={22} /> : (
              <BalanceCard balance={data.balance} handle={user.handle} monthIn={data.monthIn} monthOut={data.monthOut} wallet={user.wallet} />
            )}
            <nav className="quick-actions" aria-label="Quick actions">
              {ACTIONS.map(({ to, label, icon: Icon }) => (
                <Link key={label} to={to} className="qa">
                  <span className="qa-icon"><Icon size={22} aria-hidden="true" /></span>
                  <span>{label}</span>
                </Link>
              ))}
            </nav>
          </div>

          <section className="card" aria-labelledby="rc-h">
            <div className="card-head"><h2 id="rc-h">Pay again</h2><Link to="/contacts" className="see-all">Contacts <ChevronRight size={16} aria-hidden="true" /></Link></div>
            {loading && !data ? <div className="people-row">{[0, 1, 2, 3].map((i) => <Skeleton key={i} width={64} height={78} radius={16} />)}</div>
              : data.recentContacts.length === 0 ? <p className="muted small">People you pay will show up here.</p>
                : (
                  <ul className="people-row">
                    {data.recentContacts.map((c) => (
                      <li key={c.id}>
                        <button type="button" className="person" onClick={() => navigate(`/send?to=${encodeURIComponent(c.handle)}`)} aria-label={`Send money to ${c.fullName}`}>
                          <Avatar name={c.fullName} size={48} />
                          <span className="person-name">{c.fullName.split(' ')[0]}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
          </section>

          <div className="grid-home">
            <section className="card" aria-labelledby="chart-h">
              <div className="card-head"><h2 id="chart-h">Last 6 months</h2></div>
              {loading && !data ? <Skeleton height={200} radius={14} /> : <InOutChart months={data.months} />}
            </section>
            <section className="card" aria-labelledby="cat-h">
              <div className="card-head"><h2 id="cat-h">Spending this month</h2></div>
              {loading && !data ? <Skeleton height={200} radius={14} />
                : data.categories.length === 0 ? <EmptyState icon={PieChart} title="No spending yet this month" text="Payments you make will be grouped by category here." />
                  : <CategoryBreakdown categories={data.categories} />}
            </section>
          </div>

          <section className="card" aria-labelledby="recent-h">
            <div className="card-head"><h2 id="recent-h">Recent activity</h2><Link to="/transactions" className="see-all">See all <ChevronRight size={16} aria-hidden="true" /></Link></div>
            {loading && !data ? <SkeletonRows rows={5} />
              : data.recent.length === 0 ? (
                <EmptyState title="No transactions yet" text="Add money to your wallet to get started." action={<Link to="/add-money" className="btn btn-primary">Add money</Link>} />
              ) : (
                <ul className="txn-list">{data.recent.map((t) => <TxnRow key={t.id} t={t} onOpen={setOpen} compact />)}</ul>
              )}
          </section>
        </>
      )}
      <TxnDrawer t={open} onClose={() => setOpen(null)} />
    </div>
  )
}
