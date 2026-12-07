import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

// Apply Zen Browser-like defaults
const applyZenDefaults = () => {
  const root = document.documentElement

  // Enable zen UI mode by default (matches data-zen-ui CSS attribute selector)
  root.setAttribute('data-zen-ui', 'true')

  // Enable vertical tabs by default
  root.dataset.verticalTabs = 'true'

  // Set compact density by default
  root.dataset.density = 'compact'

  // Enable compact navigation (auto-hiding bars)
  root.setAttribute('data-compact-navigation', 'true')
}

// Apply defaults before render
applyZenDefaults()

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
