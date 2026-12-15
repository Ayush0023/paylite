import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, createMemoryRouter } from 'react-router-dom'
import App, { routes } from './App.jsx'
import { DEMO } from './lib/api.js'
import './styles.css'

const future = { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_partialHydration: true, v7_skipActionErrorRevalidation: true }

// The demo build runs inside a host page that can't use real paths or #/paths, so it keeps the route in memory.
// The normal build uses real URLs; the Spring Boot backend serves index.html for any non-/api path.
const router = DEMO
  ? createMemoryRouter(routes, { initialEntries: ['/'], future })
  : createBrowserRouter(routes, { future })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App router={router} />
  </StrictMode>,
)
