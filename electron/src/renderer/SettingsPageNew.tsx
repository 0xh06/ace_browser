import React, { useState, useEffect } from 'react'
import {
  Globe2,
  Sun,
  Moon,
  LayoutGrid,
  Settings,
  ShieldCheck,
  Accessibility,
  Maximize2,
  Minimize2,
  Touchpad,
  Monitor,
  X,
} from 'lucide-react'
import { fr } from '../shared/translations'
import type { BrowserStateProps } from '../shared/contracts'
import { ToggleSetting } from './App'

function SettingsPage({ snapshot, run, error, setError }: BrowserStateProps) {
  const settings = snapshot?.settings
  const [home, setHome] = useState(settings?.homePage ?? 'browser://newtab')
  const [accentColor, setAccentColor] = useState(settings?.accentColor ?? '#3b82f6')
  const [ntpBackground, setNtpBackground] = useState(settings?.ntpBackground ?? { type: 'gradient', value: '' })
  useEffect(() => setHome(settings?.homePage ?? 'browser://newtab'), [settings?.homePage])
  useEffect(() => setAccentColor(settings?.accentColor ?? '#3b82f6'), [settings?.accentColor])
  useEffect(() => setNtpBackground(settings?.ntpBackground ?? { type: 'gradient', value: '' }), [settings?.ntpBackground])

  return <div className="settings-layout">
    <aside className="settings-sidebar">
      <div className="sidebar-brand"><span className="brand-orb small"><Globe2 size={17} /></span><strong>browser</strong></div>
      <p className="eyebrow">{fr.generalSection}</p>
      {([
        ['appearance-settings', fr.appearanceSection, <Sun size={16} />],
        ['ui-settings', fr.uiSection, <LayoutGrid size={16} />],
        ['general-settings', fr.generalSection, <Settings size={16} />],
        ['privacy-settings', fr.privacySection, <ShieldCheck size={16} />],
        ['accessibility-settings', fr.accessibilitySection, <Accessibility size={16} />],
        ['about-settings', fr.about || 'À propos', <Globe2 size={16} />],
      ] as const).map(([id, label, icon]) => <a className="side-link" key={id as string} href={`#${id}`} onClick={() => {}}>{icon}{label}</a>)}
    </aside>
    <main className="settings-content">
      <div className="settings-heading"><p className="eyebrow">{fr.generalSection}</p><h1>{fr.settings}</h1><p>{fr.privacy}</p></div>
      <section className="settings-section" id="appearance-settings">
        <h2>{fr.appearanceSection}</h2>
        <div className="setting-row"><div><strong>{fr.themeLabel}</strong><small>{fr.appearanceSection}</small></div><div className="segmented">
          {(['system', 'light', 'dark'] as const).map((theme) => <button className={settings?.theme === theme ? 'selected' : ''} key={theme} onClick={() => void run(window.browser.setTheme(theme))}>{theme === 'system' ? <Monitor size={15} /> : theme === 'light' ? <Sun size={15} /> : <Moon size={15} />}{fr[theme === 'system' ? 'systemTheme' : theme === 'light' ? 'lightTheme' : 'darkTheme']}</button>)}
        </div></div>
        <div className="setting-row"><div><strong>{fr.densityLabel}</strong><small>{fr.densityDesc}</small></div><div className="segmented">
          {(['normal', 'compact', 'touch'] as const).map((density) => <button className={settings?.density === density ? 'selected' : ''} key={density} onClick={() => void run(window.browser.setSetting('density', density))}>{density === 'normal' ? <Maximize2 size={15} /> : density === 'compact' ? <Minimize2 size={15} /> : <Touchpad size={15} />}{fr[density === 'normal' ? 'densityNormal' : density === 'compact' ? 'densityCompact' : 'densityTouch']}</button>)}
        </div></div>
        <div className="setting-row"><div><strong>{fr.accentColorLabel}</strong><small>{fr.accentColorDesc}</small></div>
          <div className="setting-input-group">
            <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
            <input type="text" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} style={{ width: '80px', fontFamily: 'monospace' }} />
            <button className="secondary-button compact" type="button" onClick={() => { setAccentColor('#3b82f6'); run(window.browser.setSetting('accentColor', '#3b82f6')) }}>{fr.reset}</button>
            <button className="primary-button compact" type="button" onClick={() => run(window.browser.setSetting('accentColor', accentColor))}>{fr.apply}</button>
          </div>
        </div>
        <ToggleSetting title={fr.bookmarksBar} description={fr.showBookmarksBarLabel} value={settings?.showBookmarksBar ?? true} onChange={(value) => void run(window.browser.setSetting('showBookmarksBar', value))} />
      </section>
      <section className="settings-section" id="ui-settings">
        <h2>{fr.uiSection}</h2>
        <ToggleSetting title={fr.verticalTabs} description={fr.verticalTabsDesc} value={settings?.verticalTabs ?? false} onChange={(value) => void run(window.browser.setSetting('verticalTabs', value))} />
        <ToggleSetting title={fr.adaptiveToolbar} description={fr.adaptiveToolbarDesc} value={settings?.adaptiveToolbar ?? false} onChange={(value) => void run(window.browser.setSetting('adaptiveToolbar', value))} />
        <ToggleSetting title={fr.focusMode} description={fr.focusModeDesc} value={settings?.focusMode ?? false} onChange={(value) => void run(window.browser.setSetting('focusMode', value))} />
        <ToggleSetting title={fr.readerModeEnabled} description={fr.readerModeEnabledDesc} value={settings?.readerModeEnabled ?? true} onChange={(value) => void run(window.browser.setSetting('readerModeEnabled', value))} />
        <div className="setting-row"><div><strong>{fr.ntpBackgroundLabel}</strong><small>{fr.ntpBackgroundDesc}</small></div>
          <div className="setting-input-group">
            <select value={ntpBackground.type} onChange={(e) => { const newType = e.target.value as 'unsplash' | 'solid' | 'gradient' | 'custom'; setNtpBackground(prev => ({ ...prev, type: newType, value: newType === 'solid' ? '#18181b' : newType === 'gradient' ? '' : newType === 'unsplash' ? 'https://source.unsplash.com/random/1920x1080' : '' })) }}>
              <option value="gradient">{fr.ntpGradient}</option>
              <option value="solid">{fr.ntpSolid}</option>
              <option value="unsplash">{fr.ntpUnsplash}</option>
              <option value="custom">{fr.ntpCustom}</option>
            </select>
            {ntpBackground.type === 'solid' && <input type="color" value={ntpBackground.value} onChange={(e) => setNtpBackground(prev => ({ ...prev, value: e.target.value }))} />}
            {ntpBackground.type === 'custom' && <input type="url" value={ntpBackground.value} onChange={(e) => setNtpBackground(prev => ({ ...prev, value: e.target.value }))} placeholder="https://example.com/image.jpg" />}
            <button className="primary-button compact" type="button" onClick={() => run(window.browser.setSetting('ntpBackground', ntpBackground))}>{fr.apply}</button>
          </div>
        </div>
      </section>
      <section className="settings-section" id="general-settings">
        <h2>{fr.generalSection}</h2>
        <div className="setting-row"><div><strong>{fr.searchEngineLabel}</strong><small>{fr.searchEngine}</small></div><select value={settings?.searchEngine ?? 'google'} onChange={(event) => void run(window.browser.setSearchEngine(event.target.value as 'google' | 'duckduckgo' | 'brave'))}><option value="google">Google</option><option value="duckduckgo">DuckDuckGo</option><option value="brave">Brave Search</option></select></div>
        <form className="setting-row" onSubmit={(event) => { event.preventDefault(); void run(window.browser.setHomePage(home)) }}><div><strong>{fr.homepageLabel}</strong><small>{fr.homepage}</small></div><div className="setting-input-group"><input value={home} onChange={(event) => setHome(event.target.value)} /><button className="secondary-button compact" type="submit">{fr.save}</button></div></form>
      </section>
      <section className="settings-section" id="privacy-settings">
        <h2>{fr.privacySection}</h2>
        <ToggleSetting title={fr.httpsOnlyLabel} description={fr.httpsOnly} value={settings?.httpsOnly ?? false} onChange={(value) => void run(window.browser.setSetting('httpsOnly', value))} />
        <ToggleSetting title={fr.clearOnExitLabel} description={fr.clearOnExit} value={settings?.clearDataOnExit ?? false} onChange={(value) => void run(window.browser.setSetting('clearDataOnExit', value))} />
      </section>
      <section className="settings-section" id="accessibility-settings">
        <h2>{fr.accessibilitySection}</h2>
        <ToggleSetting title={fr.reducedMotion} description={fr.reducedMotionDesc} value={settings?.reducedMotion ?? false} onChange={(value) => void run(window.browser.setSetting('reducedMotion', value))} />
        <ToggleSetting title={fr.highContrast} description={fr.highContrastDesc} value={settings?.highContrast ?? false} onChange={(value) => void run(window.browser.setSetting('highContrast', value))} />
      </section>
      <section className="settings-section about-section" id="about-settings">
        <h2>{fr.about || 'À propos'}</h2><div className="about-card"><span className="brand-orb"><Globe2 size={23} /></span><div><strong>browser · version 1.0</strong><small>{fr.privacy}</small></div></div>
      </section>
      {error && <div className="inline-error" role="alert">{error}<button onClick={() => setError('')}>{fr.dismissError}<X size={14} /></button></div>}
    </main>
  </div>
}

export default SettingsPage