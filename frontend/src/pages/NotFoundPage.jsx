import { Link } from 'react-router-dom'
import { Compass, ShieldAlert } from 'lucide-react'
import { EmptyState } from '../components/ui.jsx'

export default function NotFoundPage({ forbidden }) {
  return (
    <div className="page narrow">
      <section className="card">
        <EmptyState
          icon={forbidden ? ShieldAlert : Compass}
          title={forbidden ? 'Admins only' : 'Page not found'}
          text={forbidden ? "You don't have access to this page." : "This page doesn't exist or has moved."}
          action={<Link to="/" className="btn btn-primary">Go home</Link>}
        />
      </section>
    </div>
  )
}
