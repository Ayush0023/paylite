import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

// The inline script in index.html sets data-theme before React loads, so there is no flash.
// Here we keep React in step and remember the choice.
export const THEME_KEY = 'paylite.theme'
const ThemeContext = createContext(null)

function systemTheme() {
  try {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}
function savedChoice() {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function ThemeProvider({ children }) {
  const [choice, setChoiceState] = useState(savedChoice) // 'light' | 'dark' | 'system'
  const [system, setSystem] = useState(systemTheme)
  const theme = choice === 'system' ? system : choice

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  }, [theme])

  useEffect(() => {
    if (!window.matchMedia) return undefined
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => setSystem(mq.matches ? 'dark' : 'light')
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])

  const setChoice = useCallback((c) => {
    setChoiceState(c)
    try {
      if (c === 'system') localStorage.removeItem(THEME_KEY)
      else localStorage.setItem(THEME_KEY, c)
    } catch { /* ignore */ }
  }, [])
  const toggle = useCallback(() => setChoice(theme === 'dark' ? 'light' : 'dark'), [theme, setChoice])

  const value = useMemo(() => ({ theme, choice, setChoice, toggle }), [theme, choice, setChoice, toggle])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}
