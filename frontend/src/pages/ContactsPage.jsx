import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Send, Trash2, UserPlus, Users } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApi } from '../lib/hooks.js'
import { useToast } from '../lib/toast.jsx'
import { friendlyError } from '../lib/errors.js'
import { Avatar, Banner, Button, ConfirmDialog, EmptyState, ErrorState, Field, PageHeader, SkeletonRows } from '../components/ui.jsx'

export default function ContactsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload, setData } = useApi(() => api.contacts(), [])
  const [identifier, setIdentifier] = useState('')
  const [nickname, setNickname] = useState('')
  const [errors, setErrors] = useState({})
  const [addError, setAddError] = useState(null)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [busy, setBusy] = useState(false)

  const add = async (e) => {
    e.preventDefault()
    setAddError(null)
    if (!identifier.trim()) { setErrors({ identifier: 'Enter an email, phone or handle' }); return }
    setErrors({})
    setAdding(true)
    try {
      const c = await api.addContact(identifier.trim(), nickname.trim())
      setData((list) => [...(list || []), c].sort((a, b) => a.user.fullName.localeCompare(b.user.fullName)))
      toast.success(`${c.user.fullName} added to contacts`)
      setIdentifier('')
      setNickname('')
    } catch (err) {
      setAddError(err)
      setErrors(err.fieldErrors || {})
    } finally {
      setAdding(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await api.removeContact(removing.id)
      setData((list) => list.filter((c) => c.id !== removing.id))
      toast.info(`${removing.nickname || removing.user.fullName} removed`)
      setRemoving(null)
    } catch (err) {
      toast.error(friendlyError(err))
      setRemoving(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <PageHeader title="Contacts" subtitle="People you pay often, one tap away." />
      <div className="grid-contacts">
        <form className="card form" onSubmit={add} noValidate aria-labelledby="add-h">
          <h2 id="add-h" className="card-title"><UserPlus size={18} aria-hidden="true" /> Add a contact</h2>
          <Banner>{addError && friendlyError(addError)}</Banner>
          <Field label="Email, phone or handle" error={errors.identifier}>
            {(p) => <input {...p} className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="neha@paylite" autoComplete="off" />}
          </Field>
          <Field label="Nickname" optional error={errors.nickname}>
            {(p) => <input {...p} className="input" value={nickname} maxLength={40} onChange={(e) => setNickname(e.target.value)} placeholder="Neha (flatmate)" />}
          </Field>
          <Button type="submit" busy={adding}>Add contact</Button>
        </form>

        <section className="card" aria-label="Saved contacts">
          {loading && !data ? <SkeletonRows rows={4} />
            : error && !data ? <ErrorState error={error} onRetry={reload} />
              : data.length === 0 ? <EmptyState icon={Users} title="No contacts yet" text="Add the people you pay often to send money faster." />
                : (
                  <ul className="contact-list">
                    {data.map((c) => (
                      <li key={c.id} className="contact-row">
                        <Avatar name={c.user.fullName} size={44} />
                        <div className="grow">
                          <p className="strong">{c.nickname || c.user.fullName}</p>
                          <p className="muted small">{c.nickname ? `${c.user.fullName} · ` : ''}{c.user.handle} · {c.user.maskedPhone}</p>
                        </div>
                        <div className="row-actions">
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/send?to=${encodeURIComponent(c.user.handle)}`)} aria-label={`Send money to ${c.nickname || c.user.fullName}`}>
                            <Send size={16} aria-hidden="true" /> Send
                          </button>
                          <button type="button" className="icon-btn" onClick={() => setRemoving(c)} aria-label={`Remove ${c.nickname || c.user.fullName}`}>
                            <Trash2 size={18} aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
        </section>
      </div>
      <ConfirmDialog
        open={!!removing}
        title="Remove contact?"
        message={removing && `${removing.nickname || removing.user.fullName} will be removed from your contacts. Your past payments stay as they are.`}
        confirmLabel="Remove"
        tone="danger"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </div>
  )
}
