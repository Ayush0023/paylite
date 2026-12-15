import { useEffect, useRef, useState } from 'react'
import { Delete, Lock } from 'lucide-react'
import { Dialog, Spinner } from './ui.jsx'
import { DEMO } from '../lib/api.js'

/**
 * 4-digit PIN pad in a dialog. Tap the keys or type on the keyboard.
 * onSubmit(pin) is called when 4 digits are in; it should return a promise.
 * If the dialog is still open when that promise settles (wrong PIN), the dots are cleared for another try.
 */
export default function PinDialog({ open, title = 'Enter your PayLite PIN', subtitle, error, onCancel, onSubmit, busy }) {
  const [pin, setPin] = useState('')
  const pinRef = useRef('')
  const busyRef = useRef(false)
  const mounted = useRef(true)

  useEffect(() => () => { mounted.current = false }, [])
  useEffect(() => { if (open) { setPin(''); pinRef.current = '' } }, [open])

  const update = (next) => {
    pinRef.current = next
    setPin(next)
    if (next.length === 4 && !busyRef.current) {
      busyRef.current = true
      Promise.resolve(onSubmit(next)).finally(() => {
        busyRef.current = false
        if (mounted.current) { pinRef.current = ''; setPin('') }
      })
    }
  }
  const press = (d) => { if (!busyRef.current && pinRef.current.length < 4) update(pinRef.current + d) }
  const back = () => { if (!busyRef.current) update(pinRef.current.slice(0, -1)) }

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.target && e.target.tagName === 'INPUT') return
      if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key) }
      else if (e.key === 'Backspace') { e.preventDefault(); back() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }) // re-bind every render so the handler sees fresh props

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
  return (
    <Dialog open={open} onClose={busy ? undefined : onCancel} title={title} size="sm" variant="sheet">
      <div className="pin">
        <span className="pin-lock"><Lock size={20} aria-hidden="true" /></span>
        {subtitle && <p className="pin-sub">{subtitle}</p>}
        <div className="pin-dots" role="status" aria-label={`PIN: ${pin.length} of 4 digits entered`}>
          {[0, 1, 2, 3].map((i) => <span key={i} className={`pin-dot ${i < pin.length ? 'on' : ''} ${error ? 'err' : ''}`} />)}
        </div>
        <p className="pin-msg" role="alert" aria-live="assertive">{busy ? <><Spinner size={16} /> Checking…</> : error || ' '}</p>
        <div className="pin-pad">
          {keys.map((k) => (
            <button key={k} type="button" className="pin-key" onClick={() => press(k)} disabled={busy} aria-label={`Digit ${k}`}>{k}</button>
          ))}
          <button type="button" className="pin-key pin-key-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="pin-key" onClick={() => press('0')} disabled={busy} aria-label="Digit 0">0</button>
          <button type="button" className="pin-key pin-key-ghost" onClick={back} disabled={busy} aria-label="Delete last digit"><Delete size={22} aria-hidden="true" /></button>
        </div>
        <p className="muted small center">{DEMO ? 'Demo PIN is 1234. ' : ''}Your PIN is never shown or saved on this device.</p>
      </div>
    </Dialog>
  )
}
