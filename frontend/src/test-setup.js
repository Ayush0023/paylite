import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { _forgetDemoState } from './demo/server.js'

// Each test starts from a fresh demo database and an empty localStorage.
beforeEach(() => {
  localStorage.clear()
  _forgetDemoState()
  document.documentElement.removeAttribute('data-theme')
})
afterEach(() => {
  cleanup()
})

window.scrollTo = () => {}
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false, media: query, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false },
  })
}
if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:paylite-test'
if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {}
