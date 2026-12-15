import { useEffect, useId, useState } from 'react'
import { Search, X } from 'lucide-react'
import { api } from '../lib/api.js'
import { useDebounced } from '../lib/hooks.js'
import { friendlyError } from '../lib/errors.js'
import { Avatar, Skeleton } from './ui.jsx'

/** Search PayLite users as you type (GET /api/users/lookup) or pick one of the saved contacts. */
export default function RecipientPicker({ label = 'Send to', value, onChange, contacts = [], error, autoFocus }) {
  const [q, setQ] = useState('')
  const debounced = useDebounced(q.trim(), 250)
  const [results, setResults] = useState([])
  const [state, setState] = useState('idle') // idle | loading | done | error
  const [lookupError, setLookupError] = useState(null)
  const id = useId()

  useEffect(() => {
    if (!debounced || debounced.length < 2) { setResults([]); setState('idle'); return undefined }
    let alive = true
    setState('loading')
    api.lookup(debounced).then(
      (list) => { if (alive) { setResults(list); setState('done') } },
      (e) => { if (alive) { setLookupError(e); setState('error') } },
    )
    return () => { alive = false }
  }, [debounced])

  if (value) {
    return (
      <div className="field">
        <span className="label">{label}</span>
        <div className="picked">
          <Avatar name={value.fullName} size={44} />
          <div className="grow">
            <strong>{value.fullName}</strong>
            <span className="muted small block">{value.handle} · {value.maskedPhone}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { onChange(null); setQ('') }}>
            <X size={16} aria-hidden="true" /> Change
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="input-icon">
        <Search size={18} aria-hidden="true" />
        <input
          id={id}
          type="search"
          className="input"
          placeholder="Name, email, phone or handle"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          autoFocus={autoFocus}
          aria-describedby={error ? `${id}-err` : undefined}
        />
      </div>
      {error && <p className="field-error" id={`${id}-err`}>{error}</p>}

      {state === 'loading' && (
        <div className="lookup-list" aria-busy="true">
          {[0, 1].map((i) => <div key={i} className="lookup-item"><Skeleton width={36} height={36} radius={12} /><Skeleton width="50%" /></div>)}
        </div>
      )}
      {state === 'error' && <p className="field-error">{friendlyError(lookupError)}</p>}
      {state === 'done' && results.length === 0 && <p className="muted small lookup-none">No PayLite user matches “{debounced}”.</p>}
      {state === 'done' && results.length > 0 && (
        <ul className="lookup-list" aria-label="Matching people">
          {results.map((u) => (
            <li key={u.id}>
              <button type="button" className="lookup-item" onClick={() => onChange(u)}>
                <Avatar name={u.fullName} size={36} />
                <span className="grow">
                  <span className="block strong">{u.fullName}</span>
                  <span className="muted small">{u.handle} · {u.maskedPhone}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!q && contacts.length > 0 && (
        <div className="contact-chips" aria-label="Saved contacts">
          <span className="muted small">Saved contacts</span>
          <div className="chips-row">
            {contacts.map((c) => (
              <button key={c.id} type="button" className="contact-chip" onClick={() => onChange(c.user)}>
                <Avatar name={c.user.fullName} size={28} />
                <span>{c.nickname || c.user.fullName}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
