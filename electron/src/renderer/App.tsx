import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  Clock3,
  Command,
  Copy,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  FileKey2,
  FolderOpen,
  Globe2,
  History,
  Home,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Menu,
  MoreHorizontal,
  Moon,
  Monitor,
  Pause,
  Pin,
  Play,
  Plus,
  Printer,
  Puzzle,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  Square,
  Star,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react'
import type {
  Bookmark as BookmarkEntry,
  BrowserSnapshot,
  DownloadEntry,
  ExtensionEntry,
  HistoryEntry,
  PasswordEntry,
  ResourceUsage,
  ShortcutEntry,
  TabInfo,
  Theme,
} from '../shared/contracts'
import { isInternalRoute, type InternalRoute } from '../shared/routes'
import { fr } from '../shared/translations'

const routeTitles: Record<InternalRoute, string> = {
  shell: 'browser',
  newtab: fr.newTab,
  history: fr.history,
  downloads: fr.downloads,
  bookmarks: fr.bookmarks,
  passwords: fr.passwords,
  extensions: fr.extensions,
  settings: fr.settings,
}

function useBrowserSnapshot() {
  const [snapshot, setSnapshot] = useState<BrowserSnapshot>()
  const [error, setError] = useState('')

  useEffect(() => {
    const unsubscribe = window.browser.onSnapshot(setSnapshot)
    void window.browser.getSnapshot().then(setSnapshot).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : String(reason))
    })
    return unsubscribe
  }, [])

  const run = useCallback(async (action: Promise<unknown>) => {
    try {
      await action
      setError('')
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
      return false
    }
  }, [])

  return { snapshot, error, setError, run }
}

function applyTheme(theme?: Theme) {
  const actual = theme === 'system'
    ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : theme ?? 'dark'
  document.documentElement.dataset.theme = actual
}

export function App() {
  const currentRoute = location.protocol === 'browser:' ? location.hostname : 'shell'
  const route: InternalRoute = isInternalRoute(currentRoute) ? currentRoute : 'shell'
  const browser = useBrowserSnapshot()
  useEffect(() => applyTheme(browser.snapshot?.settings.theme), [browser.snapshot?.settings.theme])
  if (route === 'shell') return <BrowserShell {...browser} />
  if (route === 'newtab') return <NewTabPage {...browser} />
  return <InternalPage route={route} {...browser} />
}

type BrowserStateProps = ReturnType<typeof useBrowserSnapshot>

function BrowserShell({ snapshot, error, setError, run }: BrowserStateProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<Array<{ title: string; url: string; source: 'history' | 'bookmark' }>>([])
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [selectedSuggestion, setSelectedSuggestion] = useState(-1)
  const [commandQuery, setCommandQuery] = useState('')
  const [draggedTab, setDraggedTab] = useState('')
  const [findText, setFindText] = useState('')
  const [resources, setResources] = useState<ResourceUsage>()
  const addressRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLElement>(null)
  const activeTab = snapshot?.tabs.find((tab) => tab.id === snapshot.activeTabId)

  // Poll for resource usage every 3 seconds
  useEffect(() => {
    const fetchResources = async () => {
      try {
        const data = await window.browser.getResources()
        setResources(data)
      } catch (err) {
        console.error('Failed to fetch resources:', err)
      }
    }
    fetchResources()
    const interval = setInterval(fetchResources, 3000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const removeFocus = window.browser.onFocusAddress(() => {
      addressRef.current?.focus()
      addressRef.current?.select()
    })
    const removePalette = window.browser.onOpenPalette(() => setPaletteOpen(true))
    const removeFind = window.browser.onFindInPage(() => setFindOpen(true))
    return () => {
      removeFocus()
      removePalette()
      removeFind()
    }
  }, [])

  useEffect(() => {
    const element = contentRef.current
    if (!element) return
    const update = () => {
      const rect = element.getBoundingClientRect()
      window.browser.setViewport({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    window.addEventListener('resize', update)
    update()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [snapshot?.settings.showBookmarksBar])

  useEffect(() => {
    window.browser.setOverlayOpen(menuOpen || paletteOpen || findOpen || (suggestionsOpen && Boolean(query)) || Boolean(error))
  }, [menuOpen, paletteOpen, findOpen, suggestionsOpen, query, error])

  useEffect(() => {
    if (!query.trim()) {
      setSuggestions([])
      return
    }
    const timeout = window.setTimeout(() => {
      void window.browser.getSuggestions(query).then(setSuggestions).catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : String(reason))
      })
    }, 90)
    return () => window.clearTimeout(timeout)
  }, [query, setError])

  const navigate = (value: string) => {
    if (!activeTab) return
    setSuggestionsOpen(false)
    setQuery('')
    void run(window.browser.navigate(activeTab.id, value))
  }

  const submitAddress = (event: FormEvent) => {
    event.preventDefault()
    const selected = suggestions[selectedSuggestion]
    navigate(selected?.url ?? query)
  }

  const keyAddress = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && suggestionsOpen) {
      event.preventDefault()
      setSelectedSuggestion((index) => Math.min(index + 1, suggestions.length - 1))
    } else if (event.key === 'ArrowUp' && suggestionsOpen) {
      event.preventDefault()
      setSelectedSuggestion((index) => Math.max(index - 1, -1))
    } else if (event.key === 'Escape') {
      setSuggestionsOpen(false)
    }
  }

  const bookmarks = snapshot?.bookmarks ?? []
  const commands = [
    { label: fr.newTab, hint: 'Ctrl+T', run: () => window.browser.createTab() },
    { label: fr.privateWindow, hint: 'Ctrl+Shift+N', run: () => window.browser.createPrivateWindow() },
    ...(snapshot?.tabs ?? []).map((tab) => ({
      label: `${fr.newTab} \u00b7 ${tab.title || tab.url}`,
      hint: '',
      run: () => window.browser.selectTab(tab.id),
    })),
    ...bookmarks.map((bookmark) => ({
      label: `${fr.bookmarks} \u00b7 ${bookmark.title}`,
      hint: '',
      run: () => window.browser.createTab(bookmark.url),
    })),
    ...(['history', 'downloads', 'bookmarks', 'passwords', 'extensions', 'settings'] as const).map((page) => ({
      label: routeTitles[page],
      hint: '',
      run: () => window.browser.openPage(page),
    })),
  ].filter((item) => item.label.toLowerCase().includes(commandQuery.toLowerCase()))

  return (
    <div className="browser-shell">
      <header className="chrome">
        {/* Top bar with brand/logo - Brave style */}
        <div className="top-bar">
          <div className="brand-mark" aria-label="browser"><Globe2 size={16} /></div>
          <div className="resource-monitor" aria-label="Ressources système">
            <span className="resource-item">
              <Activity size={12} aria-hidden="true" />
              <span className="resource-value">{resources?.cpuPercent?.toFixed(1) ?? '--'}%</span>
              <span className="resource-label">{fr.cpu || 'CPU'}</span>
            </span>
            <span className="resource-separator" aria-hidden="true">|</span>
            <span className="resource-item">
              <Monitor size={12} aria-hidden="true" />
              <span className="resource-value">
                {resources ? `${(resources.memoryUsed / 1024 / 1024 / 1024).toFixed(1)} / ${(resources.memoryTotal / 1024 / 1024 / 1024).toFixed(1)} GB` : '-- / -- GB'}
              </span>
              <span className="resource-label">{fr.ram || 'RAM'}</span>
            </span>
          </div>
        </div>

        {/* Toolbar: nav actions + prominent address bar + actions on right */}
        <div className="toolbar">
          <div className="nav-actions">
            <button className="icon-button" title={fr.back} aria-label={fr.back} disabled={!activeTab?.canGoBack} onClick={() => void run(window.browser.goBack())}><ArrowLeft size={17} /></button>
            <button className="icon-button" title={fr.forward} aria-label={fr.forward} disabled={!activeTab?.canGoForward} onClick={() => void run(window.browser.goForward())}><ArrowRight size={17} /></button>
            <button className="icon-button" title={activeTab?.loading ? fr.stop : fr.reload} aria-label={activeTab?.loading ? fr.stop : fr.reload} onClick={() => void run(activeTab?.loading ? window.browser.stop() : window.browser.reload())}>
              {activeTab?.loading ? <X size={16} /> : <RotateCw size={16} />}
            </button>
            <button className="icon-button" title={fr.home} aria-label={fr.home} onClick={() => snapshot && activeTab && navigate(snapshot.settings.homePage)}><Home size={17} /></button>
          </div>
          <form className="address-wrap" onSubmit={submitAddress}>
            <span className={`security-state ${activeTab?.url.startsWith('https://') ? 'secure' : ''}`} title={activeTab?.url.startsWith('https://') ? 'Connexion s\u00e9curis\u00e9e HTTPS' : 'Connexion non chiffr\u00e9e'}>
              {activeTab?.url.startsWith('https://') ? <LockKeyhole size={14} /> : <Globe2 size={14} />}
            </span>
            <input
              ref={addressRef}
              aria-label={fr.searchOrAddress}
              placeholder={fr.searchOrAddress}
              value={query || (activeTab?.url.startsWith('browser://') ? '' : activeTab?.url ?? '')}
              onChange={(event) => { setQuery(event.target.value); setSelectedSuggestion(-1); setSuggestionsOpen(true) }}
              onFocus={(event) => { event.currentTarget.select(); setSuggestionsOpen(Boolean(query)) }}
              onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 120)}
              onKeyDown={keyAddress}
              spellCheck={false}
            />
            {query && <button className="address-clear" type="button" aria-label={fr.clearInput} onClick={() => { setQuery(''); addressRef.current?.focus() }}><X size={14} /></button>}
            {suggestionsOpen && query && <div className="suggestions" role="listbox">
              <div className="suggestion search-suggestion" onMouseDown={(event) => event.preventDefault()} onClick={() => navigate(query)}>
                <Search size={16} /><span>{fr.searchPrompt}</span><kbd>{fr.pressEnter}</kbd>
              </div>
              {suggestions.map((item, index) => (
                <button className={`suggestion ${index === selectedSuggestion ? fr.selectedMark : ''}`} role="option" aria-selected={index === selectedSuggestion} key={item.url} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => navigate(item.url)}>
                  {item.source === 'history' ? <Clock3 size={15} /> : <Star size={15} />}
                  <span>{item.title}<small>{item.url}</small></span>
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>}
          </form>
          <div className="toolbar-actions">
            <button className={`icon-button ${bookmarks.some((item) => item.url === activeTab?.url) ? 'bookmarked' : ''}`} title={fr.bookmark} aria-label={fr.bookmark} onClick={() => void run(window.browser.toggleBookmark())}><Star size={17} /></button>
            <button className="icon-button shield-button" title={fr.privacy} aria-label={fr.privacy} onClick={() => void run(window.browser.openPage('settings'))}><ShieldCheck size={17} /></button>
            <button className="icon-button" title={fr.extensions} aria-label={fr.extensions} onClick={() => void run(window.browser.openPage('extensions'))}><Puzzle size={17} /></button>
            <button className="icon-button" title={fr.profile} aria-label={fr.profile} onClick={() => void run(window.browser.openPage('settings'))}><User size={17} /></button>
          </div>
        </div>

        {/* Tab strip BELOW toolbar - Brave style */}
        <div className="tab-strip">
          <div className="tabs" role="tablist" aria-label="Onglets">
            {(snapshot?.tabs ?? []).map((tab, index) => (
              <div
                className={`tab ${tab.id === snapshot?.activeTabId ? 'active' : ''} ${tab.pinned ? 'pinned' : ''}`}
                key={tab.id}
                role="tab"
                aria-selected={tab.id === snapshot?.activeTabId}
                draggable
                onDragStart={() => setDraggedTab(tab.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (draggedTab && draggedTab !== tab.id) void run(window.browser.reorderTab(draggedTab, index))
                  setDraggedTab('')
                }}
                onClick={() => void run(window.browser.selectTab(tab.id))}
              >
                {tab.loading ? <LoaderCircle className="spin" size={14} /> : tab.pinned ? <Pin size={13} /> : <Globe2 size={14} />}
                <span className="tab-title">{tab.title || fr.newTab}</span>
                <button className={`icon-button tab-pin ${tab.pinned ? 'is-pinned' : ''}`} title={tab.pinned ? fr.unpinTab : fr.pinTab} aria-label={tab.pinned ? fr.unpinTab : fr.pinTab} onClick={(event) => {
                  event.stopPropagation()
                  void run(window.browser.togglePinned(tab.id))
                }}><Pin size={12} /></button>
                <button className="icon-button tab-close" title={fr.closeTab} aria-label={fr.closeTab} onClick={(event) => {
                  event.stopPropagation()
                  void run(window.browser.closeTab(tab.id))
                }}><X size={13} /></button>
              </div>
            ))}
            <button className="icon-button new-tab" title={fr.newTabShortcut} aria-label={fr.newTab} onClick={() => void run(window.browser.createTab())}>
              <Plus size={16} />
            </button>
          </div>
          {snapshot?.privateWindow && <span className="private-badge"><LockKeyhole size={13} /> {fr.privateBadge}</span>}
        </div>

        {/* Bookmark strip (Favoris) - Brave style */}
        {snapshot?.settings.showBookmarksBar && <div className="bookmark-strip">
          <button className="bookmark-link" onClick={() => void run(window.browser.openPage('bookmarks'))}><Bookmark size={14} /> {fr.bookmarksTitle}</button>
          {bookmarks.slice(0, 9).map((item) => <button className="bookmark-link" key={item.id} title={item.url} onClick={() => navigate(item.url)}><Globe2 size={14} /><span>{item.title}</span></button>)}
          {!bookmarks.length && <span className="bookmark-empty">{fr.bookmarksEmpty}</span>}
        </div>}
      </header>
      <main className="web-area" ref={contentRef} aria-label="Contenu de la page" />
      {menuOpen && <div className="popover menu-popover" role="menu">
        <div className="menu-top">
          <button onClick={() => { setMenuOpen(false); void run(window.browser.createTab()) }}><Plus size={16} /> {fr.newTab} <kbd>Ctrl+T</kbd></button>
          <button onClick={() => { setMenuOpen(false); void run(window.browser.createPrivateWindow()) }}><LockKeyhole size={16} /> {fr.privateWindow} <kbd>Ctrl+Shift+N</kbd></button>
          <div className="menu-zoom"><span>{fr.zoomLabel}</span><button aria-label={fr.zoomOut} onClick={() => void run(window.browser.setZoom(-1))}>-</button><button onClick={() => void run(window.browser.setZoom(0))}>{fr.zoomReset}</button><button aria-label={fr.zoomIn} onClick={() => void run(window.browser.setZoom(1))}>+</button></div>
          <button onClick={() => { setMenuOpen(false); void run(window.browser.print()) }}><Printer size={16} /> {fr.print} <kbd>Ctrl+P</kbd></button>
          <button onClick={() => { setMenuOpen(false); setFindOpen(true) }}><Search size={16} /> {fr.find} <kbd>Ctrl+F</kbd></button>
          <div className="menu-divider" />
          {(['history', 'downloads', 'bookmarks', 'passwords', 'extensions', 'settings'] as const).map((page) => (
            <button key={page} onClick={() => { setMenuOpen(false); void run(window.browser.openPage(page)) }}>
              {page === 'history' ? <History size={16} /> : page === 'downloads' ? <Download size={16} /> : page === 'bookmarks' ? <Bookmark size={16} /> : page === 'passwords' ? <KeyRound size={16} /> : page === 'extensions' ? <Puzzle size={16} /> : <Settings size={16} />}
              {routeTitles[page]}
            </button>
          ))}
        </div>
      </div>}
      {paletteOpen && <CommandPalette query={commandQuery} setQuery={setCommandQuery} commands={commands} close={() => { setPaletteOpen(false); setCommandQuery('') }} run={run} />}
      {findOpen && <div className="find-bar">
        <Search size={16} />
        <input autoFocus value={findText} placeholder={fr.find} onChange={(event) => {
          setFindText(event.target.value)
          void run(window.browser.findInPage(event.target.value))
        }} onKeyDown={(event) => { if (event.key === 'Escape') { setFindOpen(false); void run(window.browser.findInPage('')) } }} />
        <button className="icon-button" title={fr.closeFind} onClick={() => { setFindOpen(false); void run(window.browser.findInPage('')) }}><X size={15} /></button>
      </div>}
      {error && <div className="error-toast" role="alert"><span>{error}</span><button className="icon-button" onClick={() => setError('')} aria-label={fr.dismissError}><X size={15} /></button></div>}
    </div>
  )
}

interface CommandItem { label: string; hint: string; run: () => Promise<unknown> }

function CommandPalette({ query, setQuery, commands, close, run }: {
  query: string
  setQuery: (value: string) => void
  commands: CommandItem[]
  close: () => void
  run: (action: Promise<unknown>) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  useEffect(() => { inputRef.current?.focus() }, [])
  useEffect(() => setSelectedIndex(0), [query, commands.length])
  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
    <div className="command-dialog" role="dialog" aria-modal="true" aria-label="Palette de commandes">
      <div className="command-search"><Command size={17} /><input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={fr.searchAction} onKeyDown={(event) => {
        if (event.key === fr.escapeKey) close()
        else if (event.key === 'ArrowDown') { event.preventDefault(); setSelectedIndex((index) => Math.min(index + 1, commands.length - 1)) }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setSelectedIndex((index) => Math.max(index - 1, 0)) }
        else if (event.key === 'Enter' && commands[selectedIndex]) { run(commands[selectedIndex].run()); close() }
      }} /></div>
      <div className="command-list">
        {commands.map((command, index) => <button className={index === selectedIndex ? fr.selectedMark : ''} key={`${command.label}-${index}`} onMouseEnter={() => setSelectedIndex(index)} onClick={() => { run(command.run()); close() }}><span>{command.label}</span>{command.hint && <kbd>{command.hint}</kbd>}</button>)}
        {!commands.length && <p>{fr.noResults}</p>}
      </div>
      <div className="command-foot"><span>{fr.quickNav}</span><kbd>↑ ↓</kbd><kbd>{fr.pressEnter}</kbd><kbd>{fr.escapeKey}</kbd></div>
    </div>
  </div>
}

// Helper to convert file to data URL
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function NewTabPage({ snapshot, run }: BrowserStateProps) {
  const [query, setQuery] = useState('')
  const [customize, setCustomize] = useState(false)
  const [manualUrl, setManualUrl] = useState('')
  const [manualTitle, setManualTitle] = useState('')
  const [manualExtUrl, setManualExtUrl] = useState('')
  const [shortcuts, setShortcuts] = useState<ShortcutEntry[]>([])
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<{ isUpdating: boolean; downloadPercent?: number } | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editUrl, setEditUrl] = useState('')
  const [editIcon, setEditIcon] = useState('')

  // Load shortcuts from main process
  useEffect(() => {
    window.browser.getShortcuts().then(setShortcuts).catch((err) => {
      console.error('Failed to load shortcuts:', err)
      // Fallback: try to reload from store
      window.browser.getSnapshot().then(() => window.browser.getShortcuts().then(setShortcuts).catch(console.error))
    })
  }, [])

  const open = (value: string) => {
    const active = snapshot?.tabs.find((tab) => tab.id === snapshot.activeTabId)
    if (active) void run(window.browser.navigate(active.id, value))
  }

  const handleReorder = async (sourceId: string, targetId: string) => {
    const newOrder = [...shortcuts]
    const from = newOrder.findIndex((s) => s.id === sourceId)
    const to = newOrder.findIndex((s) => s.id === targetId)
    if (from < 0 || to < 0) return
    const [moved] = newOrder.splice(from, 1)
    newOrder.splice(to, 0, moved)
    // Update order indices
    const reordered = newOrder.map((s, i) => ({ ...s, order: i }))
    await window.browser.reorderShortcuts(reordered)
    setShortcuts(reordered)
  }

  const handleAddShortcut = async (event: FormEvent) => {
    event.preventDefault()
    if (!manualTitle.trim() || !manualUrl.trim()) return
    const urlValidation = window.browser.validateUrl(manualUrl.trim())
    if (!urlValidation.valid) {
      console.warn(`Invalid URL blocked: ${urlValidation.reason}`)
      return
    }
    const newShortcut = await window.browser.addShortcut({
      title: manualTitle.trim(),
      url: manualUrl.trim(),
      icon: editIcon.trim() || undefined,
      order: shortcuts.length,
    })
    setShortcuts([...shortcuts, newShortcut])
    setManualTitle('')
    setManualUrl('')
    setEditIcon('')
  }

  const handleDownloadExtension = async () => {
    if (!manualExtUrl.trim()) return
    const urlValidation = window.browser.validateUrl(manualExtUrl.trim())
    if (!urlValidation.valid) {
      console.warn(`Invalid extension URL blocked: ${urlValidation.reason}`)
      return
    }
    await window.browser.downloadExtension(manualExtUrl.trim())
    setManualExtUrl('')
  }

  const handleCheckUpdate = async () => {
    setIsCheckingUpdate(true)
    setUpdateStatus(null)
    window.browser.checkForUpdate().then((status) => {
      setIsCheckingUpdate(false)
      setUpdateStatus(status)
    }).catch((err) => {
      console.error('Failed to check update', err)
      setIsCheckingUpdate(false)
    })
  }

  const handleInstallUpdate = async () => {
    if (!updateStatus) return
    setIsCheckingUpdate(true)
    window.browser.installUpdate().then(() => {
      setIsCheckingUpdate(false)
    }).catch((err) => {
      console.error('Failed to install update', err)
      setIsCheckingUpdate(false)
    })
  }

  const handleUpdateShortcut = async (event: FormEvent) => {
    event.preventDefault()
    if (!editingId || !editTitle.trim() || !editUrl.trim()) return
    const urlValidation = window.browser.validateUrl(editUrl.trim())
    if (!urlValidation.valid) {
      console.warn(`Invalid URL blocked: ${urlValidation.reason}`)
      return
    }
    await window.browser.updateShortcut({ id: editingId, title: editTitle.trim(), url: editUrl.trim(), icon: editIcon.trim() || undefined, order: shortcuts.find(s => s.id === editingId)?.order ?? 0 })
    setShortcuts(shortcuts.map(s => s.id === editingId ? { ...s, title: editTitle.trim(), url: editUrl.trim(), icon: editIcon.trim() || undefined } : s))
    setEditingId(null)
    setEditTitle('')
    setEditUrl('')
    setEditIcon('')
  }

  const handleRemoveShortcut = async (id: string) => {
    await window.browser.removeShortcut(id)
    setShortcuts(shortcuts.filter(s => s.id !== id))
  }

  const startEdit = (shortcut: ShortcutEntry) => {
    setEditingId(shortcut.id)
    setEditTitle(shortcut.title)
    setEditUrl(shortcut.url)
    setEditIcon(shortcut.icon ?? '')
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditTitle('')
    setEditUrl('')
    setEditIcon('')
  }

  return <div className="newtab-page">
    <div className="newtab-center">
      <div className="newtab-brand"><span className="brand-orb"><Globe2 size={28} /></span><span>browser</span></div>
      <form className="newtab-search" onSubmit={(event) => { event.preventDefault(); open(query) }}>
        <Search size={19} />
        <input autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={fr.searchOrAddress} aria-label={fr.searchOrAddress} />
        {query && <button type="button" aria-label={fr.clearInput} onClick={() => setQuery('')}><X size={16} /></button>}
      </form>
      <section className="quick-sites">
        <div className="section-heading"><h2>{fr.recentSites}</h2><button className="text-button" onClick={() => setCustomize((value) => !value)}>{fr.customizeBtn}</button></div>
        {customize && <div className="customize-panel">
          <span>{fr.recentSites}</span>
          <form onSubmit={handleAddShortcut}>
            <div className="customize-form-row">
              <input value={manualTitle} onChange={(event) => setManualTitle(event.target.value)} placeholder="Nom du raccourci" aria-label="Nom du raccourci" />
              <input value={manualUrl} onChange={(event) => setManualUrl(event.target.value)} placeholder={fr.manualUrlPlaceholder} aria-label={fr.manualUrlPlaceholder} type="url" />
              <div className="icon-input-group">
                <input value={editIcon} onChange={(event) => setEditIcon(event.target.value)} placeholder="Icône (emoji ou URL)" aria-label="Icône (emoji ou URL)" />
                <label className="icon-upload-label">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (event) => {
                      const file = event.target.files?.[0]
                      if (file) {
                        const dataUrl = await fileToDataUrl(file)
                        setEditIcon(dataUrl)
                      }
                    }}
                    style={{ display: 'none' }}
                    ref={(el) => { if (el) el.id = `icon-upload-new` }}
                  />
                  <span className="icon-upload-btn" onClick={(event) => {
                    event.preventDefault()
                    document.getElementById(`icon-upload-new`)?.click()
                  }}>📁</span>
                </label>
              </div>
              <button className="primary-button" type="submit">{fr.add}</button>
            </div>
          </form>
          {/* Extension download form */}
          {customize && <div className="extension-download-form">
            <div className="customize-form-row">
              <input value={manualExtUrl} onChange={(event) => setManualExtUrl(event.target.value)} placeholder={fr.extensionDownloadPlaceholder} aria-label={fr.extensionDownloadPlaceholder} type="url" />
              <button className="primary-button" onClick={handleDownloadExtension}>{fr.downloadExtension}</button>
              <small>{fr.extensionDownloadHelp}</small>
            </div>
          </div>}
          {customize && <div className="auto-update-form">
            <div className="customize-form-row">
              <small>{fr.updateAvailable}</small>
              <button className="secondary-button" onClick={handleCheckUpdate}>{fr.checkForUpdate}</button>
              {isUpdating && <small>{fr.updating}</small>}
            </div>
            {updateStatus && (
              <div className="customize-form-row">
                {updateStatus.downloadPercent && <small>{fr.downloadPercent(updateStatus.downloadPercent)}</small>}
                <button className="primary-button" onClick={handleInstallUpdate}>{fr.installUpdate}</button>
              </div>
            )}
          </div>}
        </div>}
        {shortcuts.length ? <div className="shortcut-grid">
          {shortcuts.map((shortcut, index) => <div className="shortcut-wrapper" key={shortcut.id}>
            {editingId === shortcut.id ? (
              <form onSubmit={handleUpdateShortcut} className="shortcut-tile editing">
                <div className="customize-form-row">
                  <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} placeholder="Nom" aria-label="Nom" autoFocus />
                  <input value={editUrl} onChange={(event) => setEditUrl(event.target.value)} placeholder="URL" aria-label="URL" type="url" />
                  <div className="icon-input-group">
                    <input value={editIcon} onChange={(event) => setEditIcon(event.target.value)} placeholder="Icône (emoji ou URL)" aria-label="Icône (emoji ou URL)" />
                    <label className="icon-upload-label">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (event) => {
                          const file = event.target.files?.[0]
                          if (file) {
                            const dataUrl = await fileToDataUrl(file)
                            setEditIcon(dataUrl)
                          }
                        }}
                        style={{ display: 'none' }}
                        ref={(el) => { if (el) el.id = `icon-upload-${shortcut.id}` }}
                      />
                      <span className="icon-upload-btn" onClick={(event) => {
                        event.preventDefault()
                        document.getElementById(`icon-upload-${shortcut.id}`)?.click()
                      }}>📁</span>
                    </label>
                  </div>
                  <button className="primary-button" type="submit">{fr.save}</button>
                  <button className="secondary-button" type="button" onClick={cancelEdit}>{fr.cancel}</button>
                </div>
              </form>
            ) : (
              <button
                className="shortcut-tile"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', shortcut.id)
                  event.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault()
                  handleReorder(event.dataTransfer.getData('text/plain'), shortcut.id)
                }}
                onDragEnter={(event) => {
                  event.preventDefault()
                  event.currentTarget.classList.add('drag-over')
                }}
                onDragLeave={(event) => {
                  event.currentTarget.classList.remove('drag-over')
                }}
                onClick={() => open(shortcut.url)}
                title={`${shortcut.title} — ${shortcut.url}`}
                onContextMenu={(event) => {
                  event.preventDefault()
                  setEditingId(shortcut.id)
                  setEditTitle(shortcut.title)
                  setEditUrl(shortcut.url)
                  setEditIcon(shortcut.icon ?? '')
                }}
              >
                <span className="site-avatar">
                  {shortcut.icon ? (
                    shortcut.icon.startsWith('http') || shortcut.icon.startsWith('data:') ? (
                      <img src={shortcut.icon} alt="" style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }} />
                    ) : (
                      shortcut.icon
                    )
                  ) : (
                    shortcut.title[0]?.toUpperCase() ?? 'W'
                  )}
                </span>
                <span className="shortcut-title">{shortcut.title}</span>
                <span className="shortcut-index">{index + 1}</span>
                <button
                  className="shortcut-edit"
                  onClick={(event) => {
                    event.stopPropagation()
                    startEdit(shortcut)
                  }}
                  aria-label="Modifier"
                >
                  <MoreHorizontal size={12} />
                </button>
                <button
                  className="shortcut-delete"
                  onClick={(event) => {
                    event.stopPropagation()
                    handleRemoveShortcut(shortcut.id)
                  }}
                  aria-label="Supprimer"
                >
                  <Trash2 size={12} />
                </button>
              </button>
            )}
          </div>)}
          {/* Add new shortcut button in customize mode */}
          {customize && <button className="shortcut-tile add-shortcut" onClick={() => {
            setEditingId('new')
            setEditTitle('')
            setEditUrl('')
            setEditIcon('')
          }}>
            <span className="site-avatar"><Plus size={20} /></span>
            <span className="shortcut-title">{fr.add}</span>
          </button>}
        </div> : <p className="empty-note">{fr.noRecentSites}</p>}
      </section>
    </div>
    <div className="newtab-footer">
      <button className="quiet-button" onClick={() => void run(window.browser.openPage('settings'))}><Settings size={15} /> {fr.settingsBtn}</button>
      {snapshot?.privateWindow && <span className="private-note"><LockKeyhole size={14} /> {fr.privateNote}</span>}
    </div>
  </div>
}

function InternalPage({ route, snapshot, error, setError, run }: BrowserStateProps & { route: InternalRoute }) {
  const [passwords, setPasswords] = useState<PasswordEntry[]>([])
  const refreshPasswords = useCallback(() => {
    void window.browser.listPasswords().then(setPasswords).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
  }, [setError])
  useEffect(() => { if (route === 'passwords') refreshPasswords() }, [route, refreshPasswords])

  if (route === 'settings') return <SettingsPage snapshot={snapshot} run={run} error={error} setError={setError} />
  return <div className="internal-page">
    <aside className="page-sidebar">
      <div className="sidebar-brand"><span className="brand-orb small"><Globe2 size={17} /></span><strong>browser</strong></div>
      <nav aria-label="Pages du navigateur">
        {(['newtab', 'history', 'downloads', 'bookmarks', 'passwords', 'extensions', 'settings'] as const).map((page) => {
          const Icon = page === 'newtab' ? Home : page === 'history' ? History : page === 'downloads' ? Download : page === 'bookmarks' ? Bookmark : page === 'passwords' ? KeyRound : page === 'extensions' ? Puzzle : Settings
          return <button className="side-link" key={page} onClick={() => void run(window.browser.navigateInternal(page))}><Icon size={17} />{routeTitles[page]}</button>
        })}
      </nav>
      {snapshot?.privateWindow && <p className="side-private"><LockKeyhole size={14} /> {fr.privateWindow}</p>}
    </aside>
    <main className="page-content">
      <div className="page-title-row"><div><p className="eyebrow">{fr.browserBadge}</p><h1>{routeTitles[route]}</h1></div>
        {route === 'history' && !snapshot?.privateWindow && <button className="secondary-button" onClick={() => void run(window.browser.clearHistory())}><Trash2 size={15} /> {fr.clearHistoryBtn}</button>}
        {route === 'extensions' && <button className="primary-button" onClick={() => void run(window.browser.openExtensionsFolder())}><Plus size={16} /> {fr.loadExtensionBtn}</button>}
      </div>
      {route === 'history' && <HistoryPage entries={snapshot?.history ?? []} activeTabId={snapshot?.activeTabId ?? ''} run={run} />}
      {route === 'downloads' && <DownloadsPage entries={snapshot?.downloads ?? []} run={run} />}
      {route === 'bookmarks' && <BookmarksPage entries={snapshot?.bookmarks ?? []} activeTabId={snapshot?.activeTabId ?? ''} run={run} />}
      {route === 'passwords' && <PasswordsPage entries={passwords} refresh={refreshPasswords} run={run} />}
      {route === 'extensions' && <ExtensionsPage entries={snapshot?.extensions ?? []} run={run} />}
      {error && <div className="inline-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Fermer"><X size={14} /></button></div>}
    </main>
  </div>
}

function HistoryPage({ entries, activeTabId, run }: { entries: HistoryEntry[]; activeTabId: string; run: BrowserStateProps['run'] }) {
  const [query, setQuery] = useState('')
  const filtered = entries.filter((entry) => `${entry.title} ${entry.url}`.toLowerCase().includes(query.toLowerCase()))
  return <section className="page-card">
    <div className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={fr.searchHistoryPlaceholder} aria-label={fr.searchHistoryPlaceholder} /></div>
    {filtered.length ? <div className="record-list">{filtered.map((entry) => <div className="record-row" key={entry.id}>
      <Clock3 size={17} className="muted-icon" /><div className="record-main"><strong>{entry.title}</strong><button className="url-button" onClick={() => void run(window.browser.navigate(activeTabId, entry.url))}>{entry.url}</button></div>
      <time>{new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(entry.visitedAt)}</time>
      <button className="icon-button" aria-label={fr.deleteEntry} title={fr.deleteEntry} onClick={() => void run(window.browser.removeHistoryEntry(entry.id))}><X size={15} /></button>
    </div>)}</div> : <EmptyState icon={<History size={22} />} title={fr.noHistoryFound} text={entries.length ? fr.tryOtherSearch : fr.historyEmpty} />}
  </section>
}

function DownloadsPage({ entries, run }: { entries: DownloadEntry[]; run: BrowserStateProps['run'] }) {
  return <section className="page-card">
    {entries.length ? <div className="record-list">{entries.map((entry) => {
      const progress = entry.totalBytes ? Math.round(entry.receivedBytes / entry.totalBytes * 100) : 0
      return <div className="download-row" key={entry.id}>
        <span className="download-file"><ArrowDownToLine size={17} /></span>
        <div className="record-main"><strong>{entry.filename}</strong><small>{entry.state === 'completed' ? fr.stateCompleted : entry.state === 'progressing' ? `${progress} % \u00b7 ${formatBytes(entry.receivedBytes)} / ${formatBytes(entry.totalBytes)}` : entry.state === 'paused' ? `${fr.statePaused} ${progress} %` : entry.state === 'cancelled' ? fr.stateCancelled : fr.stateFailed}</small>
          {(entry.state === 'progressing' || entry.state === 'paused') && <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>}
        </div>
        <div className="record-actions">
          {entry.state === 'progressing' && <button className="icon-button" title={fr.pauseBtn} onClick={() => void run(window.browser.pauseDownload(entry.id))}><Pause size={15} /></button>}
          {(entry.state === 'paused' || (entry.state === 'interrupted' && entry.resumable)) && <button className="icon-button" title={fr.resumeBtn} onClick={() => void run(window.browser.resumeDownload(entry.id))}><Play size={15} /></button>}
          {entry.state === 'completed' && <button className="icon-button" title={fr.openFileBtn} onClick={() => void run(window.browser.openDownload(entry.id))}><ExternalLink size={15} /></button>}
          {entry.state === 'completed' && <button className="icon-button" title={fr.showInFolderBtn} onClick={() => void run(window.browser.showDownloadInFolder(entry.id))}><FolderOpen size={15} /></button>}
          {entry.state === 'progressing' && <button className="icon-button" title={fr.cancelBtn} onClick={() => void run(window.browser.cancelDownload(entry.id))}><X size={15} /></button>}
        </div>
      </div>
    })}</div> : <EmptyState icon={<Download size={22} />} title={fr.noDownloads} text={fr.downloadsEmpty} />}
  </section>
}

function BookmarksPage({ entries, activeTabId, run }: { entries: BookmarkEntry[]; activeTabId: string; run: BrowserStateProps['run'] }) {
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const add = (event: FormEvent) => {
    event.preventDefault()
    void run(window.browser.addBookmark(title, url)).then((success) => {
      if (success) { setTitle(''); setUrl('') }
    })
  }
  return <section className="page-card">
    <form className="form-grid bookmark-form" onSubmit={add}>
      <label>{fr.bookmarkNameLabel}<input value={title} onChange={(event) => setTitle(event.target.value)} required placeholder={fr.bookmarkNamePlaceholder} /></label>
      <label>{fr.bookmarkUrlLabel}<input value={url} onChange={(event) => setUrl(event.target.value)} required type="url" placeholder={fr.bookmarkUrlPlaceholder} /></label>
      <button className="primary-button" type="submit"><Plus size={15} /> {fr.add}</button>
    </form>
    {entries.length ? <div className="record-list">{entries.map((entry) => <div className="record-row" key={entry.id}>
      <Bookmark size={17} className="muted-icon" /><div className="record-main"><strong>{entry.title}</strong><small>{entry.url}</small></div>
      <button className="icon-button" title={fr.openFileBtn} onClick={() => void run(window.browser.navigate(activeTabId, entry.url))}><ExternalLink size={15} /></button>
      <button className="icon-button" title={fr.remove} onClick={() => void run(window.browser.removeBookmark(entry.id))}><Trash2 size={15} /></button>
    </div>)}</div> : <EmptyState icon={<Bookmark size={22} />} title={fr.noBookmarks} text={fr.bookmarksHint} />}
  </section>
}

function PasswordsPage({ entries, refresh, run }: { entries: PasswordEntry[]; refresh: () => void; run: BrowserStateProps['run'] }) {
  const [origin, setOrigin] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [revealed, setRevealed] = useState<Record<string, string>>({})
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(window.browser.addPassword(origin, username, password)).then((success) => {
      if (!success) return
      setPassword('')
      refresh()
    })
  }
  return <section className="page-card">
    <div className="secure-callout"><LockKeyhole size={17} /><span>{fr.secureCallout}</span></div>
    <form className="form-grid password-form" onSubmit={submit}>
      <label>{fr.originLabel}<input value={origin} onChange={(event) => setOrigin(event.target.value)} required type="url" placeholder={fr.bookmarkUrlPlaceholder} /></label>
      <label>{fr.usernameLabel}<input value={username} onChange={(event) => setUsername(event.target.value)} required autoComplete="username" /></label>
      <label>{fr.passwordLabel}<input value={password} onChange={(event) => setPassword(event.target.value)} required type="password" autoComplete="new-password" /></label>
      <button className="primary-button" type="submit"><Plus size={15} /> {fr.saveBtn}</button>
    </form>
    {entries.length ? <div className="record-list">{entries.map((entry) => <div className="record-row" key={entry.id}>
      <FileKey2 size={17} className="muted-icon" /><div className="record-main"><strong>{entry.origin}</strong><small>{entry.username}</small></div>
      <code className="password-mask">{revealed[entry.id] ?? '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022'}</code>
      <button className="icon-button" title={revealed[entry.id] ? fr.hidePassword : fr.showPassword} onClick={() => {
        if (revealed[entry.id]) setRevealed((state) => ({ ...state, [entry.id]: '' }))
        else void window.browser.revealPassword(entry.id).then((value) => setRevealed((state) => ({ ...state, [entry.id]: value }))).catch((reason: unknown) => run(Promise.reject(reason)))
      }}>{revealed[entry.id] ? <EyeOff size={15} /> : <Eye size={15} />}</button>
      <button className="icon-button" title={fr.copyPassword || 'Copier le mot de passe'} onClick={() => void run(window.browser.copyPassword(entry.id))}><Copy size={15} /></button>
      <button className="icon-button" title={fr.remove} onClick={() => void run(window.browser.removePassword(entry.id)).then(refresh)}><Trash2 size={15} /></button>
    </div>)}</div> : <EmptyState icon={<KeyRound size={22} />} title={fr.emptyTitle} text={fr.emptyText} />}
  </section>
}

function ExtensionsPage({ entries, run }: { entries: ExtensionEntry[]; run: BrowserStateProps['run'] }) {
  return <section className="page-card">
    <p className="page-description">{fr.extensionLoadError}</p>
    {entries.length ? <div className="record-list">{entries.map((entry) => <div className="record-row" key={entry.id}>
      <Puzzle size={18} className="muted-icon" /><div className="record-main"><strong>{entry.name}</strong><small>Version {entry.version} \u00b7 {entry.path}</small></div>
      <span className={`status-pill ${entry.enabled ? 'enabled' : ''}`}>{entry.enabled ? fr.extensionEnabled : fr.extensionDisabled}</span>
      <button className="secondary-button compact" onClick={() => void run(window.browser.toggleExtension(entry.id, !entry.enabled))}>{entry.enabled ? fr.extensionRemove : fr.add}</button>
      <button className="icon-button" title={fr.remove} onClick={() => void run(window.browser.removeExtension(entry.id))}><Trash2 size={15} /></button>
    </div>)}</div> : <EmptyState icon={<Puzzle size={22} />} title={fr.noBookmarks} text={fr.bookmarksHint} />}
  </section>
}

function SettingsPage({ snapshot, run, error, setError }: BrowserStateProps) {
  const settings = snapshot?.settings
  const [home, setHome] = useState(settings?.homePage ?? 'browser://newtab')
  useEffect(() => setHome(settings?.homePage ?? 'browser://newtab'), [settings?.homePage])
  return <div className="settings-layout">
    <aside className="settings-sidebar">
      <div className="sidebar-brand"><span className="brand-orb small"><Globe2 size={17} /></span><strong>browser</strong></div>
      <p className="eyebrow">{fr.generalSection}</p>
      {[
        ['appearance-settings', fr.appearanceSection, <Sun size={16} />],
        ['general-settings', fr.generalSection, <Settings size={16} />],
        ['privacy-settings', fr.privacySection, <ShieldCheck size={16} />],
        ['about-settings', fr.about || '\u00c0 propos', <Globe2 size={16} />],
      ].map(([id, label, icon]) => <a className="side-link" key={id as string} href={`#${id}`} onClick={() => {}}>{icon}{label}</a>)}
    </aside>
    <main className="settings-content">
      <div className="settings-heading"><p className="eyebrow">{fr.generalSection}</p><h1>{fr.settings}</h1><p>{fr.privacy}</p></div>
      <section className="settings-section" id="appearance-settings">
        <h2>{fr.appearanceSection}</h2>
        <div className="setting-row"><div><strong>{fr.themeLabel}</strong><small>{fr.appearanceSection}</small></div><div className="segmented">
          {(['system', 'light', 'dark'] as const).map((theme) => <button className={settings?.theme === theme ? 'selected' : ''} key={theme} onClick={() => void run(window.browser.setTheme(theme))}>{theme === 'system' ? <Monitor size={15} /> : theme === 'light' ? <Sun size={15} /> : <Moon size={15} />}{fr[theme === 'system' ? 'systemTheme' : theme === 'light' ? 'lightTheme' : 'darkTheme']}</button>)}
        </div></div>
        <ToggleSetting title={fr.bookmarksBar} description={fr.showBookmarksBarLabel} value={settings?.showBookmarksBar ?? true} onChange={(value) => void run(window.browser.setSetting('showBookmarksBar', value))} />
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
      <section className="settings-section about-section" id="about-settings">
        <h2>{fr.about || '\u00c0 propos'}</h2><div className="about-card"><span className="brand-orb"><Globe2 size={23} /></span><div><strong>browser · version 1.0</strong><small>{fr.privacy}</small></div></div>
      </section>
      {error && <div className="inline-error" role="alert">{error}<button onClick={() => setError('')}>{fr.dismissError}<X size={14} /></button></div>}
    </main>
  </div>
}

function ToggleSetting({ title, description, value, onChange }: { title: string; description: string; value: boolean; onChange: (value: boolean) => void }) {
  return <div className="setting-row"><div><strong>{title}</strong><small>{description}</small></div>
    <button className={`toggle ${value ? 'on' : ''}`} role="switch" aria-checked={value} aria-label={title} onClick={() => onChange(!value)}><span /></button>
  </div>
}

function EmptyState({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="empty-state"><span>{icon}</span><strong>{title}</strong><p>{text}</p></div>
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 o'
  const units = ['o', 'Ko', 'Mo', 'Go']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`
}
