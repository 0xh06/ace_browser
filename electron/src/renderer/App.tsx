import React, { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Command,
  Copy,
  Download,
  Edit2,
  Eye,
  EyeOff,
  ExternalLink,
  FileKey2,
  FolderOpen,
  FolderPlus,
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
  Send,
  Settings,
  ShieldCheck,
  Square,
  Star,
  Sun,
  Trash2,
  Type,
  User,
  X,
  Layers,
  Image,
  Camera,
  Scissors,
  Zap,
  Maximize,
  Minimize,
  Grid,
  List,
  Palette,
  Volume2,
  VolumeX,
  Hash,
  RefreshCw,
  Trash,
  Settings2,
  Keyboard,
  HelpCircle,
  ExternalLink as ExternalLinkIcon,
  Sidebar as SidebarIcon,
  ToggleLeft,
  ToggleRight,
  Maximize2,
  Minimize2,
  Touchpad,
  LayoutGrid,
  Accessibility,
  Cloud,
  CloudOff,
  AlertCircle,
  CheckCircle,
  LogOut,
  Menu as MenuIcon,
  UserCheck,
  UserCog,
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
  Density,
  TabGroup,
  TabPerformance,
  ScreenshotOptions,
  RecentlyClosedTab,
  AccentColor,
  NtpBackground,
} from '../shared/contracts'
import { isInternalRoute, type InternalRoute } from '../shared/routes'
import { fr } from '../shared/translations'
import { rendererLogger } from '../shared/logger'

const routeTitles: Record<InternalRoute, string> = {
  shell: 'browser',
  newtab: fr.newTab,
  history: fr.history,
  downloads: fr.downloads,
  bookmarks: fr.bookmarks,
  passwords: fr.passwords,
  extensions: fr.extensions,
  settings: fr.settings,
  sync: fr.syncSettings,
  ai: 'IA',
}

const sidebarViewLabels: Record<'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai', string> = {
  bookmarks: fr.bookmarks,
  history: fr.history,
  extensions: fr.extensions,
  downloads: fr.downloads,
  ai: 'IA',
}

function useBrowserSnapshot() {
  const [snapshot, setSnapshot] = useState<BrowserSnapshot>()
  const [error, setError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarView, setSidebarView] = useState<'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'>('bookmarks')
  const [tabGroups, setTabGroups] = useState<TabGroup[]>([])
  const [tabSearchOpen, setTabSearchOpen] = useState(false)
  const [tabSearchQuery, setTabSearchQuery] = useState('')
  const [tabSearchResults, setTabSearchResults] = useState<TabInfo[]>([])
  const [readerModeActive, setReaderModeActive] = useState(false)
  const [focusModeActive, setFocusModeActive] = useState(false)
  const [recentlyClosedTabs, setRecentlyClosedTabs] = useState<RecentlyClosedTab[]>([])
  const [splitViewActive, setSplitViewActive] = useState(false)
  const [splitViewTabId, setSplitViewTabId] = useState<string | null>(null)
  const [tabPerformance, setTabPerformance] = useState<TabPerformance[]>([])
  const [shortcutsHintOpen, setShortcutsHintOpen] = useState(false)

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

  const runWithState = useCallback(async (action: Promise<unknown>, stateUpdate: () => void) => {
    try {
      await action
      stateUpdate()
      setError('')
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
      return false
    }
  }, [])

  return {
    snapshot, error, setError, run, runWithState,
    sidebarOpen, setSidebarOpen,
    sidebarView, setSidebarView,
    tabGroups, setTabGroups,
    tabSearchOpen, setTabSearchOpen,
    tabSearchQuery, setTabSearchQuery,
    tabSearchResults, setTabSearchResults,
    readerModeActive, setReaderModeActive,
    focusModeActive, setFocusModeActive,
    recentlyClosedTabs, setRecentlyClosedTabs,
    splitViewActive, setSplitViewActive,
    splitViewTabId, setSplitViewTabId,
    tabPerformance, setTabPerformance,
    shortcutsHintOpen, setShortcutsHintOpen,
  }
}

function applyTheme(theme?: Theme, density?: Density, accentColor?: string, reducedMotion?: boolean, highContrast?: boolean) {
  const actual = theme === 'system'
    ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : theme ?? 'dark'
  document.documentElement.dataset.theme = actual

  if (density) {
    document.documentElement.dataset.density = density
  }

  if (accentColor) {
    document.documentElement.style.setProperty('--accent-user', accentColor)
    document.documentElement.style.setProperty('--accent', accentColor)
  }

  if (reducedMotion) {
    document.documentElement.dataset.reducedMotion = 'true'
  } else {
    document.documentElement.dataset.reducedMotion = 'false'
  }

  if (highContrast) {
    document.documentElement.dataset.highContrast = 'true'
  } else {
    document.documentElement.dataset.highContrast = 'false'
  }
}

export function App() {
  const currentRoute = location.protocol === 'browser:' ? location.hostname : 'shell'
  const route: InternalRoute = isInternalRoute(currentRoute) ? currentRoute : 'shell'
  const browser = useBrowserSnapshot()
  useEffect(() => applyTheme(
    browser.snapshot?.settings.theme,
    browser.snapshot?.settings.density,
    browser.snapshot?.settings.accentColor,
    browser.snapshot?.settings.reducedMotion,
    browser.snapshot?.settings.highContrast
  ), [
    browser.snapshot?.settings.theme,
    browser.snapshot?.settings.density,
    browser.snapshot?.settings.accentColor,
    browser.snapshot?.settings.reducedMotion,
    browser.snapshot?.settings.highContrast
  ])

  // Update sidebar state from settings
  useEffect(() => {
    if (browser.snapshot?.settings.sidebarOpen !== undefined) {
      browser.setSidebarOpen(browser.snapshot.settings.sidebarOpen)
    }
    if (browser.snapshot?.settings.sidebarView) {
      browser.setSidebarView(browser.snapshot.settings.sidebarView)
    }
  }, [browser.snapshot?.settings.sidebarOpen, browser.snapshot?.settings.sidebarView])

  if (route === 'shell') return <BrowserShell {...browser} />
  if (route === 'newtab') return <NewTabPage {...browser} />
  if (route === 'ai') return <AIPage {...browser} />
  return <InternalPage route={route} {...browser} />
}

type BrowserStateProps = ReturnType<typeof useBrowserSnapshot>

function BrowserShell({
  snapshot, error, setError, run, runWithState,
  sidebarOpen, setSidebarOpen,
  sidebarView, setSidebarView,
  tabGroups, setTabGroups,
  tabSearchOpen, setTabSearchOpen,
  tabSearchQuery, setTabSearchQuery,
  tabSearchResults, setTabSearchResults,
  readerModeActive, setReaderModeActive,
  focusModeActive, setFocusModeActive,
  recentlyClosedTabs, setRecentlyClosedTabs,
  splitViewActive, setSplitViewActive,
  splitViewTabId, setSplitViewTabId,
  tabPerformance, setTabPerformance,
  shortcutsHintOpen, setShortcutsHintOpen,
 }: BrowserStateProps) {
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
  const [readerModeContent, setReaderModeContent] = useState<string>('')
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
        rendererLogger.error('Failed to fetch resources', undefined, err instanceof Error ? err : new Error(String(err)))
      }
    }
    fetchResources()
    const interval = setInterval(fetchResources, 3000)
    return () => clearInterval(interval)
  }, [])

  // Poll for tab performance
  useEffect(() => {
    const fetchPerformance = async () => {
      try {
        const data = await window.browser.getTabPerformance()
        setTabPerformance(data)
      } catch (err) {
        rendererLogger.error('Failed to fetch tab performance', undefined, err instanceof Error ? err : new Error(String(err)))
      }
    }
    fetchPerformance()
    const interval = setInterval(fetchPerformance, 5000)
    return () => clearInterval(interval)
  }, [])

  // Load recently closed tabs
  useEffect(() => {
    (async () => {
      const snapshot = await window.browser.getSnapshot()
      if (snapshot.recentlyClosedTabs) {
        setRecentlyClosedTabs(snapshot.recentlyClosedTabs)
      }
    })()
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
    window.browser.setOverlayOpen(menuOpen || paletteOpen || findOpen || (suggestionsOpen && Boolean(query)) || Boolean(error) || sidebarOpen || tabSearchOpen || shortcutsHintOpen)
  }, [menuOpen, paletteOpen, findOpen, suggestionsOpen, query, error, sidebarOpen, tabSearchOpen, shortcutsHintOpen])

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

  // Sidebar handlers
  const toggleSidebar = async () => {
    await run(window.browser.toggleSidebar())
    setSidebarOpen(!sidebarOpen)
  }

  const setSidebarViewHandler = async (view: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai') => {
    await run(window.browser.setSidebarView(view))
    setSidebarView(view)
  }

  // Tab Groups handlers
  const createTabGroup = async () => {
    const title = prompt('Nom du groupe d\'onglets:')
    if (!title) return
    const colors = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']
    const color = colors[Math.floor(Math.random() * colors.length)]
    await run(window.browser.createTabGroup(title, color))
    const snapshot = await window.browser.getSnapshot()
    if (snapshot.tabGroups) setTabGroups(snapshot.tabGroups)
  }

  const addTabToGroup = async (tabId: string, groupId: string) => {
    await run(window.browser.addTabToGroup(tabId, groupId))
    const snapshot = await window.browser.getSnapshot()
    if (snapshot.tabGroups) setTabGroups(snapshot.tabGroups)
  }

  const removeTabFromGroup = async (tabId: string) => {
    await run(window.browser.removeTabFromGroup(tabId))
    const snapshot = await window.browser.getSnapshot()
    if (snapshot.tabGroups) setTabGroups(snapshot.tabGroups)
  }

  const toggleTabGroup = async (groupId: string) => {
    await run(window.browser.toggleTabGroup(groupId))
    const snapshot = await window.browser.getSnapshot()
    if (snapshot.tabGroups) setTabGroups(snapshot.tabGroups)
  }

  const deleteTabGroup = async (groupId: string) => {
    await run(window.browser.deleteTabGroup(groupId))
    const snapshot = await window.browser.getSnapshot()
    if (snapshot.tabGroups) setTabGroups(snapshot.tabGroups)
  }

  const renameTabGroup = async (groupId: string) => {
    const title = prompt('Nouveau nom:')
    if (!title) return
    await run(window.browser.renameTabGroup(groupId, title))
    const snapshot = await window.browser.getSnapshot()
    if (snapshot.tabGroups) setTabGroups(snapshot.tabGroups)
  }

  // Tab Search
  const openTabSearch = async () => {
    setTabSearchOpen(true)
    setTabSearchQuery('')
    const results = await window.browser.searchTabs('')
    setTabSearchResults(results)
  }

  const searchTabs = async (query: string) => {
    setTabSearchQuery(query)
    const results = await window.browser.searchTabs(query)
    setTabSearchResults(results)
  }

  const closeTabSearch = () => {
    setTabSearchOpen(false)
    setTabSearchQuery('')
    setTabSearchResults([])
  }

  // Reader Mode
  const toggleReaderMode = async () => {
    if (readerModeActive) {
      await run(window.browser.disableReaderMode())
      setReaderModeActive(false)
      setReaderModeContent('')
    } else {
      await run(window.browser.enableReaderMode())
      setReaderModeActive(true)
      // Get reader mode content from the webview
      // This would need to be implemented via IPC from the webview
    }
  }

  // Screenshot
  const takeScreenshot = async (type: 'visible' | 'region' | 'fullpage') => {
    const options: ScreenshotOptions = { type }
    if (type === 'region') {
      // For region, we'd need a selection UI
      // For now, just take visible
      options.type = 'visible'
    }
    const dataUrl = await window.browser.takeScreenshot(options)
    if (dataUrl) {
      // Download the screenshot
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = `screenshot-${Date.now()}.png`
      link.click()
    }
  }

  // Split View
  const toggleSplitView = async (tabId?: string) => {
    if (splitViewActive) {
      await run(window.browser.closeSplitView())
      setSplitViewActive(false)
      setSplitViewTabId(null)
    } else if (tabId) {
      await run(window.browser.splitView(tabId))
      setSplitViewActive(true)
      setSplitViewTabId(tabId)
    }
  }

  // Tab Deduplication
  const deduplicateTabs = async () => {
    const count = await window.browser.deduplicateTabs()
    if (count > 0) {
      const snapshot = await window.browser.getSnapshot()
      // The snapshot will be updated via onSnapshot
    }
  }

  // Recently Closed Tabs
  const reopenClosedTab = async (tabData: RecentlyClosedTab) => {
    await run(window.browser.reopenClosedTab(tabData))
    const snapshot = await window.browser.getSnapshot()
    if (snapshot.recentlyClosedTabs) setRecentlyClosedTabs(snapshot.recentlyClosedTabs)
  }

  const clearRecentlyClosed = async () => {
    await run(window.browser.clearRecentlyClosed())
    setRecentlyClosedTabs([])
  }

  // Keyboard shortcuts hint
  const toggleShortcutsHint = () => {
    setShortcutsHintOpen(!shortcutsHintOpen)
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
            {/* Sidebar toggle */}
            <button className={`icon-button sidebar-toggle ${sidebarOpen ? 'active' : ''}`} title={sidebarOpen ? fr.closeSidebar : fr.openSidebar} aria-label={sidebarOpen ? fr.closeSidebar : fr.openSidebar} onClick={toggleSidebar}>
              <SidebarIcon size={17} />
            </button>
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
            {/* Reader mode button */}
            {activeTab?.url?.startsWith('http') && <ReaderModeButton active={readerModeActive} onToggle={toggleReaderMode} />}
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
            {/* Screenshot button */}
            <button className="icon-button" title={fr.screenshot} aria-label={fr.screenshot} onClick={() => takeScreenshot('visible')}>
              <Camera size={17} />
            </button>
            {/* Tab search button */}
            <button className="icon-button" title={fr.tabSearch} aria-label={fr.tabSearch} onClick={openTabSearch}>
              <Search size={17} />
            </button>
            <button className="icon-button shield-button" title={fr.privacy} aria-label={fr.privacy} onClick={() => void run(window.browser.openPage('settings'))}><ShieldCheck size={17} /></button>
            <button className="icon-button" title={fr.extensions} aria-label={fr.extensions} onClick={() => void run(window.browser.openPage('extensions'))}><Puzzle size={17} /></button>
            <ProfileButton
              snapshot={snapshot}
              run={run}
              runWithState={runWithState}
              error={error}
              setError={setError}
              sidebarOpen={sidebarOpen}
              setSidebarOpen={setSidebarOpen}
              sidebarView={sidebarView}
              setSidebarView={setSidebarView}
              tabGroups={tabGroups}
              setTabGroups={setTabGroups}
              tabSearchOpen={tabSearchOpen}
              setTabSearchOpen={setTabSearchOpen}
              tabSearchQuery={tabSearchQuery}
              setTabSearchQuery={setTabSearchQuery}
              tabSearchResults={tabSearchResults}
              setTabSearchResults={setTabSearchResults}
              readerModeActive={readerModeActive}
              setReaderModeActive={setReaderModeActive}
              focusModeActive={focusModeActive}
              setFocusModeActive={setFocusModeActive}
              recentlyClosedTabs={recentlyClosedTabs}
              setRecentlyClosedTabs={setRecentlyClosedTabs}
              splitViewActive={splitViewActive}
              setSplitViewActive={setSplitViewActive}
              splitViewTabId={splitViewTabId}
              setSplitViewTabId={setSplitViewTabId}
              tabPerformance={tabPerformance}
              setTabPerformance={setTabPerformance}
              shortcutsHintOpen={shortcutsHintOpen}
              setShortcutsHintOpen={setShortcutsHintOpen}
            />
            {/* Shortcuts hint */}
            <button className="icon-button" title={fr.shortcutsHint} aria-label={fr.shortcutsHint} onClick={toggleShortcutsHint}>
              <HelpCircle size={17} />
            </button>
          </div>
        </div>

        {/* Tab Groups Bar */}
        {snapshot?.tabGroups && snapshot.tabGroups.length > 0 && (
          <TabGroupsUI
            groups={snapshot.tabGroups}
            tabs={snapshot.tabs}
            activeTabId={snapshot.activeTabId}
            onCreateGroup={createTabGroup}
            onAddToGroup={addTabToGroup}
            onRemoveFromGroup={removeTabFromGroup}
            onToggleGroup={toggleTabGroup}
            onDeleteGroup={deleteTabGroup}
            onRenameGroup={renameTabGroup}
          />
        )}

        {/* Tab strip BELOW toolbar - Brave style */}
        <div className="tab-strip">
          <div className="tabs" role="tablist" aria-label="Onglets">
            {(snapshot?.tabs ?? []).map((tab, index) => {
              // Don't show tabs that are in a collapsed group
              const group = snapshot?.tabGroups?.find(g => g.id === tab.groupId)
              if (group?.collapsed) return null

              return (
                <div
                  className={`tab ${tab.id === snapshot?.activeTabId ? 'active' : ''} ${tab.pinned ? 'pinned' : ''} ${tab.groupId ? 'grouped' : ''}`}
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
                  {tab.audioState === 'playing' && <Volume2 size={12} className="tab-audio" />}
                  {tab.audioState === 'muted' && <VolumeX size={12} className="tab-audio muted" />}
                  <button className={`icon-button tab-pin ${tab.pinned ? 'is-pinned' : ''}`} title={tab.pinned ? fr.unpinTab : fr.pinTab} aria-label={tab.pinned ? fr.unpinTab : fr.pinTab} onClick={(event) => {
                    event.stopPropagation()
                    void run(window.browser.togglePinned(tab.id))
                  }}><Pin size={12} /></button>
                  <button className="icon-button tab-close" title={fr.closeTab} aria-label={fr.closeTab} onClick={(event) => {
                    event.stopPropagation()
                    void run(window.browser.closeTab(tab.id))
                  }}><X size={13} /></button>
                </div>
              )
            })}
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

      {/* Sidebar */}
      <Sidebar
        snapshot={snapshot ?? null}
        run={run}
        open={sidebarOpen}
        view={sidebarView}
        onClose={() => setSidebarOpen(false)}
        onViewChange={setSidebarViewHandler}
      />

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

      {/* Tab Search Overlay */}
      <TabSearchOverlay
        open={tabSearchOpen}
        onClose={closeTabSearch}
        query={tabSearchQuery}
        setQuery={searchTabs}
        results={tabSearchResults}
        run={run}
      />

      {/* Split View Divider */}
      <SplitViewDivider
        active={splitViewActive}
        tabId={splitViewTabId}
        onClose={() => toggleSplitView()}
      />

      {/* Focus Mode Indicator */}
      <FocusModeIndicator
        active={focusModeActive}
        onToggle={() => run(window.browser.setSetting('focusMode', false)).then(() => setFocusModeActive(false))}
      />

      {/* Tab Performance Indicators */}
      <TabPerformanceIndicators performance={tabPerformance} />

      {/* Shortcuts Hint Overlay */}
      <ShortcutsHintOverlay
        open={shortcutsHintOpen}
        onClose={toggleShortcutsHint}
      />

      {/* Recently Closed Tabs (could be a dropdown from menu) */}
      {recentlyClosedTabs.length > 0 && (
        <div className="recently-closed-popover">
          <RecentlyClosedMenu
            tabs={recentlyClosedTabs}
            onReopen={reopenClosedTab}
            onClear={clearRecentlyClosed}
          />
        </div>
      )}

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
      rendererLogger.error('Failed to load shortcuts', undefined, err instanceof Error ? err : new Error(String(err)))
      // Fallback: try to reload from store
      window.browser.getSnapshot().then(() => window.browser.getShortcuts().then(setShortcuts).catch((err) =>
        rendererLogger.error('Failed to load shortcuts (fallback)', undefined, err instanceof Error ? err : new Error(String(err)))
      ))
    })
  }, [])

  const open = (value: string) => {
    const active = snapshot?.tabs.find((tab) => tab.id === snapshot.activeTabId)
    if (active) run(window.browser.navigate(active.id, value))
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
      rendererLogger.warn(`Invalid URL blocked: ${urlValidation.reason}`)
      return
    }
    await window.browser.addShortcut({
      title: manualTitle.trim(),
      url: manualUrl.trim(),
      icon: editIcon.trim() || undefined,
      orderIndex: shortcuts.length,
    })
    // Refresh shortcuts from main process
    const updatedShortcuts = await window.browser.getShortcuts()
    setShortcuts(updatedShortcuts)
    setManualTitle('')
    setManualUrl('')
    setEditIcon('')
  }

  const handleDownloadExtension = async () => {
    if (!manualExtUrl.trim()) return
    const urlValidation = window.browser.validateUrl(manualExtUrl.trim())
    if (!urlValidation.valid) {
      rendererLogger.warn(`Invalid extension URL blocked: ${urlValidation.reason}`)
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
      rendererLogger.error('Failed to check update', undefined, err instanceof Error ? err : new Error(String(err)))
      setIsCheckingUpdate(false)
    })
  }

  const handleInstallUpdate = async () => {
    if (!updateStatus) return
    setIsCheckingUpdate(true)
    window.browser.installUpdate().then(() => {
      setIsCheckingUpdate(false)
    }).catch((err) => {
      rendererLogger.error('Failed to install update', undefined, err instanceof Error ? err : new Error(String(err)))
      setIsCheckingUpdate(false)
    })
  }

  const handleUpdateShortcut = async (event: FormEvent) => {
    event.preventDefault()
    if (!editingId || !editTitle.trim() || !editUrl.trim()) return
    const urlValidation = window.browser.validateUrl(editUrl.trim())
    if (!urlValidation.valid) {
      rendererLogger.warn(`Invalid URL blocked: ${urlValidation.reason}`)
      return
    }
    await window.browser.updateShortcut({ id: editingId, title: editTitle.trim(), url: editUrl.trim(), icon: editIcon.trim() || undefined, orderIndex: shortcuts.find(s => s.id === editingId)?.orderIndex ?? 0 })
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
              {updateStatus?.isUpdating && <small>{fr.updating}</small>}
            </div>
            {updateStatus && (
              <div className="customize-form-row">
                {updateStatus.downloadPercent && <small>{updateStatus.downloadPercent}%</small>}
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

function InternalPage({ route, snapshot, error, setError, run, runWithState, sidebarOpen, setSidebarOpen, sidebarView, setSidebarView, tabGroups, setTabGroups, tabSearchOpen, setTabSearchOpen, tabSearchQuery, setTabSearchQuery, tabSearchResults, setTabSearchResults, readerModeActive, setReaderModeActive, focusModeActive, setFocusModeActive, recentlyClosedTabs, setRecentlyClosedTabs, splitViewActive, setSplitViewActive, splitViewTabId, setSplitViewTabId, tabPerformance, setTabPerformance, shortcutsHintOpen, setShortcutsHintOpen }: BrowserStateProps & { route: InternalRoute }) {
  const [passwords, setPasswords] = useState<PasswordEntry[]>([])
  const refreshPasswords = useCallback(() => {
    void window.browser.listPasswords().then(setPasswords).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
  }, [setError])
  useEffect(() => { if (route === 'passwords') refreshPasswords() }, [route, refreshPasswords])

  if (route === 'settings') return <SettingsPage snapshot={snapshot} error={error} setError={setError} run={run} runWithState={runWithState} sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} sidebarView={sidebarView} setSidebarView={setSidebarView} tabGroups={tabGroups} setTabGroups={setTabGroups} tabSearchOpen={tabSearchOpen} setTabSearchOpen={setTabSearchOpen} tabSearchQuery={tabSearchQuery} setTabSearchQuery={setTabSearchQuery} tabSearchResults={tabSearchResults} setTabSearchResults={setTabSearchResults} readerModeActive={readerModeActive} setReaderModeActive={setReaderModeActive} focusModeActive={focusModeActive} setFocusModeActive={setFocusModeActive} recentlyClosedTabs={recentlyClosedTabs} setRecentlyClosedTabs={setRecentlyClosedTabs} splitViewActive={splitViewActive} setSplitViewActive={setSplitViewActive} splitViewTabId={splitViewTabId} setSplitViewTabId={setSplitViewTabId} tabPerformance={tabPerformance} setTabPerformance={setTabPerformance} shortcutsHintOpen={shortcutsHintOpen} setShortcutsHintOpen={setShortcutsHintOpen} />
  return <div className="internal-page">
    <aside className="page-sidebar">
      <div className="sidebar-brand"><span className="brand-orb small"><Globe2 size={17} /></span><strong>browser</strong></div>
      <nav aria-label="Pages du navigateur">
        {(['newtab', 'history', 'downloads', 'bookmarks', 'passwords', 'extensions', 'settings', 'sync'] as const).map((page) => {
          const Icon = page === 'newtab' ? Home : page === 'history' ? History : page === 'downloads' ? Download : page === 'bookmarks' ? Bookmark : page === 'passwords' ? KeyRound : page === 'extensions' ? Puzzle : page === 'settings' ? Settings : RefreshCw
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
      {route === 'sync' && <SyncPage snapshot={snapshot} error={error} setError={setError} run={run} runWithState={runWithState} sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} sidebarView={sidebarView} setSidebarView={setSidebarView} tabGroups={tabGroups} setTabGroups={setTabGroups} tabSearchOpen={tabSearchOpen} setTabSearchOpen={setTabSearchOpen} tabSearchQuery={tabSearchQuery} setTabSearchQuery={setTabSearchQuery} tabSearchResults={tabSearchResults} setTabSearchResults={setTabSearchResults} readerModeActive={readerModeActive} setReaderModeActive={setReaderModeActive} focusModeActive={focusModeActive} setFocusModeActive={setFocusModeActive} recentlyClosedTabs={recentlyClosedTabs} setRecentlyClosedTabs={setRecentlyClosedTabs} splitViewActive={splitViewActive} setSplitViewActive={setSplitViewActive} splitViewTabId={splitViewTabId} setSplitViewTabId={setSplitViewTabId} tabPerformance={tabPerformance} setTabPerformance={setTabPerformance} shortcutsHintOpen={shortcutsHintOpen} setShortcutsHintOpen={setShortcutsHintOpen} />}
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
  const [accentColor, setAccentColor] = useState(settings?.accentColor ?? '#3b82f6')
  const [ntpBackground, setNtpBackground] = useState(settings?.ntpBackground ?? { type: 'gradient', value: '' })
  useEffect(() => setHome(settings?.homePage ?? 'browser://newtab'), [settings?.homePage])
  useEffect(() => setAccentColor(settings?.accentColor ?? '#3b82f6'), [settings?.accentColor])
  useEffect(() => setNtpBackground(settings?.ntpBackground ?? { type: 'gradient', value: '' }), [settings?.ntpBackground])

  return <div className="settings-layout">
    <aside className="settings-sidebar">
      <div className="sidebar-brand"><span className="brand-orb small"><Globe2 size={17} /></span><strong>browser</strong></div>
      <p className="eyebrow">{fr.generalSection}</p>
      {[
        ['appearance-settings', fr.appearanceSection, <Sun size={16} />],
        ['ui-settings', fr.uiSection, <LayoutGrid size={16} />],
        ['general-settings', fr.generalSection, <Settings size={16} />],
        ['privacy-settings', fr.privacySection, <ShieldCheck size={16} />],
        ['accessibility-settings', fr.accessibilitySection, <Accessibility size={16} />],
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
            <select value={ntpBackground.type} onChange={(e) => { const newType = e.target.value as NtpBackground['type']; setNtpBackground(prev => ({ ...prev, type: newType, value: newType === 'solid' ? '#18181b' : newType === 'gradient' ? '' : newType === 'unsplash' ? 'https://source.unsplash.com/random/1920x1080' : '' })) }}>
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
        <h2>{fr.about || '\u00c0 propos'}</h2><div className="about-card"><span className="brand-orb"><Globe2 size={23} /></span><div><strong>browser · version 1.0</strong><small>{fr.privacy}</small></div></div>
      </section>
      {error && <div className="inline-error" role="alert">{error}<button onClick={() => setError('')}>{fr.dismissError}<X size={14} /></button></div>}
    </main>
  </div>
}

export function ToggleSetting({ title, description, value, onChange }: { title: string; description: string; value: boolean; onChange: (value: boolean) => void }) {
  return <div className="setting-row"><div><strong>{title}</strong><small>{description}</small></div>
    <button className={`toggle ${value ? 'on' : ''}`} role="switch" aria-checked={value} aria-label={title} onClick={() => onChange(!value)}><span /></button>
  </div>
}

// NtpBackground is now exported from contracts.ts

function EmptyState({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="empty-state"><span>{icon}</span><strong>{title}</strong><p>{text}</p></div>
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 o'
  const units = ['o', 'Ko', 'Mo', 'Go']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`
}

// Profile Button with OAuth dropdown
function ProfileButton({
  snapshot,
  run,
  runWithState,
  error,
  setError,
  sidebarOpen,
  setSidebarOpen,
  sidebarView,
  setSidebarView,
  tabGroups,
  setTabGroups,
  tabSearchOpen,
  setTabSearchOpen,
  tabSearchQuery,
  setTabSearchQuery,
  tabSearchResults,
  setTabSearchResults,
  readerModeActive,
  setReaderModeActive,
  focusModeActive,
  setFocusModeActive,
  recentlyClosedTabs,
  setRecentlyClosedTabs,
  splitViewActive,
  setSplitViewActive,
  splitViewTabId,
  setSplitViewTabId,
  tabPerformance,
  setTabPerformance,
  shortcutsHintOpen,
  setShortcutsHintOpen,
 }: BrowserStateProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [oauthState, setOauthState] = useState<{ signedIn: boolean; user?: { email: string; name: string; picture?: string }; loading: boolean }>({
    signedIn: false,
    loading: true,
  })
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Check OAuth status on mount and when snapshot changes
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const tokens = await window.browser.oauthGetAllTokens()
        const googleToken = tokens?.find((t: any) => t.provider === 'google')
        if (googleToken) {
          setOauthState({
            signedIn: true,
            user: {
              email: googleToken.user_email || '',
              name: googleToken.user_name || googleToken.user_email || 'Utilisateur',
              picture: googleToken.user_picture || undefined,
            },
            loading: false,
          })
        } else {
          setOauthState({ signedIn: false, loading: false })
        }
      } catch (err) {
        rendererLogger.error('Failed to check OAuth status', undefined, err instanceof Error ? err : new Error(String(err)))
        setOauthState({ signedIn: false, loading: false })
      }
    }
    checkAuth()
  }, [snapshot])

  // Handle sign in
  const handleSignIn = async () => {
    setOauthState(prev => ({ ...prev, loading: true }))
    try {
      // The main process handles the OAuth flow via window.browser.oauthSetToken
      // We need to trigger the OAuth flow from the main process
      await window.browser.oauthSetToken({ provider: 'google' } as any)
    } catch (err) {
      rendererLogger.error('Sign in failed', undefined, err instanceof Error ? err : new Error(String(err)))
      setError(fr.signInFailed)
    }
  }

  // Handle sign out
  const handleSignOut = async () => {
    if (!confirm(fr.signOutConfirm)) return
    try {
      const tokens = await window.browser.oauthGetAllTokens()
      const googleToken = tokens?.find((t: any) => t.provider === 'google')
      if (googleToken) {
        await window.browser.oauthRemoveToken('google')
      }
      // Also clear sync metadata
      await window.browser.syncRemoveMetadata('google_pending_changes')
      await window.browser.syncRemoveMetadata('last_sync_time')
      await window.browser.syncRemoveMetadata('sync_enabled')
      setOauthState({ signedIn: false, loading: false })
      setDropdownOpen(false)
    } catch (err) {
      rendererLogger.error('Sign out failed', undefined, err instanceof Error ? err : new Error(String(err)))
    }
  }

  // Handle manage account (navigate to sync settings)
  const handleManageAccount = () => {
    setDropdownOpen(false)
    void run(window.browser.openPage('sync'))
  }

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false)
      }
    }
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [dropdownOpen])

  if (oauthState.loading) {
    return (
      <button className="icon-button profile-button loading" onClick={() => setDropdownOpen(!dropdownOpen)} aria-label={fr.profile}>
        <LoaderCircle size={17} className="spin" />
      </button>
    )
  }

  return (
    <div className="profile-button-wrapper" ref={dropdownRef}>
      <button
        className={`icon-button profile-button ${oauthState.signedIn ? 'signed-in' : ''}`}
        onClick={() => setDropdownOpen(!dropdownOpen)}
        aria-label={oauthState.signedIn ? fr.signedInAs : fr.signIn}
        aria-expanded={dropdownOpen}
        aria-haspopup="true"
      >
        {oauthState.signedIn && oauthState.user?.picture ? (
          <img
            src={oauthState.user.picture}
            alt={oauthState.user.name}
            className="profile-avatar"
          />
        ) : oauthState.signedIn ? (
          <div className="profile-avatar placeholder">{oauthState.user?.name?.[0]?.toUpperCase() || 'U'}</div>
        ) : (
          <User size={17} />
        )}
        {oauthState.signedIn && <ChevronDown size={12} className="profile-chevron" />}
      </button>

      {dropdownOpen && (
        <div className="profile-dropdown" role="menu">
          {oauthState.signedIn ? (
            <>
              <div className="profile-dropdown-header">
                {oauthState.user?.picture && <img src={oauthState.user.picture} alt="" className="dropdown-avatar" />}
                <div className="dropdown-user-info">
                  <strong>{oauthState.user?.name}</strong>
                  <small>{oauthState.user?.email}</small>
                </div>
              </div>
              <div className="profile-dropdown-divider" />
              <div className="profile-dropdown-sync-status">
                <div className="sync-status-indicator">
                  <span className={`sync-dot ${snapshot?.syncEnabled ? 'synced' : 'paused'}`} />
                  <span>{snapshot?.syncEnabled ? fr.syncEnabled : fr.syncDisabled}</span>
                </div>
                {snapshot?.lastSyncTime && (
                  <div className="sync-last-time">
                    <Clock3 size={12} />
                    <span>{fr.lastSync}: {new Date(snapshot.lastSyncTime).toLocaleString()}</span>
                  </div>
                )}
                {snapshot?.pendingChanges && snapshot.pendingChanges > 0 && (
                  <div className="sync-pending">
                    <AlertCircle size={12} />
                    <span>{snapshot.pendingChanges} {fr.syncPendingChanges}</span>
                  </div>
                )}
              </div>
              <div className="profile-dropdown-divider" />
              <button className="dropdown-item" role="menuitem" onClick={handleManageAccount}>
                <Cloud size={14} /> {fr.syncSettings}
              </button>
              <button className="dropdown-item" role="menuitem" onClick={() => { setDropdownOpen(false); void run(window.browser.openPage('settings')) }}>
                <UserCog size={14} /> {fr.manageAccount}
              </button>
              <div className="profile-dropdown-divider" />
              <button className="dropdown-item danger" role="menuitem" onClick={handleSignOut}>
                <LogOut size={14} /> {fr.signOut}
              </button>
            </>
          ) : (
            <>
              <div className="profile-dropdown-header">
                <div className="dropdown-user-info">
                  <strong>{fr.signInToSync}</strong>
                </div>
              </div>
              <div className="profile-dropdown-divider" />
              <button className="dropdown-item primary" role="menuitem" onClick={handleSignIn}>
                <UserCheck size={14} /> {fr.signIn}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// Sync Page Component
function SyncPage({ snapshot, run, runWithState, error, setError, sidebarOpen, setSidebarOpen, sidebarView, setSidebarView, tabGroups, setTabGroups, tabSearchOpen, setTabSearchOpen, tabSearchQuery, setTabSearchQuery, tabSearchResults, setTabSearchResults, readerModeActive, setReaderModeActive, focusModeActive, setFocusModeActive, recentlyClosedTabs, setRecentlyClosedTabs, splitViewActive, setSplitViewActive, splitViewTabId, setSplitViewTabId, tabPerformance, setTabPerformance, shortcutsHintOpen, setShortcutsHintOpen }: BrowserStateProps) {
  const [syncEnabled, setSyncEnabled] = useState(false)
  const [dataTypes, setDataTypes] = useState({
    bookmarks: true,
    history: true,
    passwords: true,
    extensions: true,
    settings: true,
    openTabs: true,
  })
  const [syncInterval, setSyncInterval] = useState('5min')
  const [lastSync, setLastSync] = useState<string | null>(null)
  const [pendingChanges, setPendingChanges] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [user, setUser] = useState<{ email: string; name: string; picture?: string } | null>(null)
  const [signInLoading, setSignInLoading] = useState(false)

  // Load sync settings and OAuth info on mount
  useEffect(() => {
    const loadSyncData = async () => {
      try {
        // Get OAuth token for user info
        const tokens = await window.browser.oauthGetAllTokens()
        const googleToken = tokens?.find((t: any) => t.provider === 'google')
        if (googleToken) {
          setUser({
            email: googleToken.user_email || '',
            name: googleToken.user_name || googleToken.user_email || 'Utilisateur',
            picture: googleToken.user_picture || undefined,
          })
        }

        // Get sync metadata
        const [enabled, interval, lastSyncTime, pending, bookmarks, history, passwords, extensions, settings, openTabs] = await Promise.all([
          window.browser.syncGetMetadata('sync_enabled'),
          window.browser.syncGetMetadata('sync_interval'),
          window.browser.syncGetMetadata('last_sync_time'),
          window.browser.syncGetMetadata('pending_changes'),
          window.browser.syncGetMetadata('sync_bookmarks'),
          window.browser.syncGetMetadata('sync_history'),
          window.browser.syncGetMetadata('sync_passwords'),
          window.browser.syncGetMetadata('sync_extensions'),
          window.browser.syncGetMetadata('sync_settings'),
          window.browser.syncGetMetadata('sync_open_tabs'),
        ])

        setSyncEnabled(enabled === 'true')
        setSyncInterval(interval || '5min')
        setLastSync(lastSyncTime || null)
        setPendingChanges(parseInt(pending || '0', 10))
        setDataTypes({
          bookmarks: bookmarks !== 'false',
          history: history !== 'false',
          passwords: passwords !== 'false',
          extensions: extensions !== 'false',
          settings: settings !== 'false',
          openTabs: openTabs !== 'false',
        })
      } catch (err) {
        rendererLogger.error('Failed to load sync data', undefined, err as Error)
      }
    }
    loadSyncData()
  }, [snapshot])

  // Toggle sync on/off
  const toggleSync = async (enabled: boolean) => {
    setSyncEnabled(enabled)
    try {
      await window.browser.syncSetMetadata('sync_enabled', String(enabled))
    } catch (err) {
      rendererLogger.error('Failed to toggle sync', undefined, err as Error)
      setSyncEnabled(!enabled)
    }
  }

  // Toggle data type
  const toggleDataType = async (key: keyof typeof dataTypes, value: boolean) => {
    setDataTypes(prev => ({ ...prev, [key]: value }))
    try {
      await window.browser.syncSetMetadata(`sync_${key}`, String(value))
    } catch (err) {
      rendererLogger.error(`Failed to toggle ${key}`, undefined, err as Error)
    }
  }

  // Change sync interval
  const changeSyncInterval = async (interval: string) => {
    setSyncInterval(interval)
    try {
      await window.browser.syncSetMetadata('sync_interval', interval)
    } catch (err) {
      rendererLogger.error('Failed to change sync interval', undefined, err as Error)
    }
  }

  // Manual sync
  const handleSyncNow = async () => {
    setSyncing(true)
    try {
      // Trigger sync in main process
      const result = await (window.browser as any).syncNow?.()
      if (result) {
        const now = Date.now()
        setLastSync(new Date(now).toLocaleString())
        await window.browser.syncSetMetadata('last_sync_time', String(now))
        setPendingChanges(0)
        await window.browser.syncSetMetadata('pending_changes', '0')
      }
    } catch (err) {
      rendererLogger.error('Sync failed', undefined, err as Error)
      setError(fr.syncError)
    } finally {
      setSyncing(false)
    }
  }

  // Sign out
  const handleSignOut = async () => {
    if (!confirm(fr.signOutConfirm)) return
    try {
      await window.browser.oauthRemoveToken('google')
      await window.browser.syncRemoveMetadata('sync_enabled')
      await window.browser.syncRemoveMetadata('last_sync_time')
      await window.browser.syncRemoveMetadata('pending_changes')
      setSyncEnabled(false)
      setUser(null)
      setPendingChanges(0)
      setLastSync(null)
    } catch (err) {
      rendererLogger.error('Sign out failed', undefined, err as Error)
    }
  }

  return (
    <div className="settings-layout">
      <aside className="settings-sidebar">
        <div className="sidebar-brand"><span className="brand-orb small"><Globe2 size={17} /></span><strong>browser</strong></div>
        <p className="eyebrow">{fr.generalSection}</p>
        <a className="side-link active" href="#sync-settings" onClick={() => {}}><Cloud size={16} />{fr.syncSettings}</a>
        {user && <a className="side-link" href="#account" onClick={() => {}}><UserCog size={16} />{fr.manageAccount}</a>}
      </aside>
      <main className="settings-content">
        <div className="settings-heading"><p className="eyebrow">{fr.syncSettings}</p><h1>{fr.syncSettings}</h1><p>{fr.signInToSync}</p></div>

        {/* Account Info */}
        {user && (
          <section className="settings-section" id="account">
            <h2>{fr.manageAccount}</h2>
            <div className="account-card">
              {user.picture ? <img src={user.picture} alt={user.name} className="account-avatar" /> : <div className="account-avatar placeholder">{user.name[0].toUpperCase()}</div>}
              <div className="account-info">
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </div>
              <button className="secondary-button" onClick={handleSignOut}>
                <LogOut size={14} /> {fr.signOut}
              </button>
            </div>
          </section>
        )}

        {/* Sync Status */}
        <section className="settings-section" id="sync-settings">
          <h2>{fr.syncStatus}</h2>

          <div className="setting-row">
            <div>
              <strong>{fr.syncEngine}</strong>
              <small>{fr.syncStatus}</small>
            </div>
            <button
              className={`toggle ${syncEnabled ? 'on' : ''}`}
              role="switch"
              aria-checked={syncEnabled}
              aria-label={fr.syncEngine}
              onClick={() => toggleSync(!syncEnabled)}
            ><span /></button>
          </div>

          {syncEnabled && (
            <>
              <div className="setting-row">
                <div>
                  <strong>{fr.lastSync}</strong>
                  <small>{fr.syncStatus}</small>
                </div>
                <div className="setting-value">
                  {lastSync ? (
                    <>
                      {lastSync}
                      {pendingChanges > 0 && (
                        <span className="pending-badge">
                          <AlertCircle size={12} />
                          {pendingChanges} {fr.syncPendingChanges}
                        </span>
                      )}
                    </>
                  ) : (
                    <em>{fr.noSyncYet || 'Jamais synchronisé'}</em>
                  )}
                </div>
              </div>

              <div className="setting-row">
                <div>
                  <strong>{fr.syncNow}</strong>
                  <small>{fr.syncStatus}</small>
                </div>
                <button
                  className="primary-button compact"
                  onClick={handleSyncNow}
                  disabled={syncing}
                >
                  {syncing ? (
                    <>
                      <LoaderCircle size={14} className="spin" /> {fr.syncing || 'Synchronisation...'}
                    </>
                  ) : (
                    <>
                      <RefreshCw size={14} /> {fr.syncNow}
                    </>
                  )}
                </button>
              </div>

              <div className="setting-row">
                <div>
                  <strong>{fr.syncInterval}</strong>
                  <small>{fr.syncStatus}</small>
                </div>
                <select
                  value={syncInterval}
                  onChange={(e) => changeSyncInterval(e.target.value)}
                  className="settings-select"
                >
                  <option value="5min">{fr.syncInterval5min}</option>
                  <option value="15min">{fr.syncInterval15min}</option>
                  <option value="30min">{fr.syncInterval30min}</option>
                  <option value="1hour">{fr.syncInterval1hour}</option>
                  <option value="manual">{fr.syncManual}</option>
                </select>
              </div>
            </>
          )}

          {syncEnabled && (
            <>
              <div className="setting-row">
                <div>
                  <strong>{fr.syncDataTypes}</strong>
                  <small>{fr.syncStatus}</small>
                </div>
              </div>

              <div className="sync-data-types">
                {([
                  { key: 'bookmarks', label: fr.syncBookmarks, icon: Bookmark },
                  { key: 'history', label: fr.syncHistory, icon: History },
                  { key: 'passwords', label: fr.syncPasswords, icon: KeyRound },
                  { key: 'extensions', label: fr.syncExtensions, icon: Puzzle },
                  { key: 'settings', label: fr.syncSettings, icon: Settings },
                  { key: 'openTabs', label: fr.syncOpenTabs, icon: Layers },
                ] as const).map(({ key, label, icon: Icon }) => (
                  <div className="sync-data-type" key={key}>
                    <Icon size={16} />
                    <label>
                      <span>{label}</span>
                      <button
                        className={`toggle ${dataTypes[key as keyof typeof dataTypes] ? 'on' : ''}`}
                        role="switch"
                        aria-checked={dataTypes[key as keyof typeof dataTypes]}
                        aria-label={label}
                        onClick={() => toggleDataType(key, !dataTypes[key as keyof typeof dataTypes])}
                      ><span /></button>
                    </label>
                  </div>
                ))}
              </div>
            </>
          )}

          {error && <div className="inline-error" role="alert">{error}<button onClick={() => setError('')}>{fr.dismissError}<X size={14} /></button></div>}
        </section>

        {!user && (
          <section className="settings-section" id="signin-prompt">
            <div className="signin-prompt">
              <CloudOff size={48} />
              <h3>{fr.signInToSync}</h3>
              <p>{fr.signInToSync}</p>
              <button className="primary-button" onClick={() => {
                setSignInLoading(true)
                window.browser.oauthSetToken({ provider: 'google' } as any).catch((err: any) => {
                  rendererLogger.error('Sign in failed', undefined, err as Error)
                  setError(fr.signInFailed)
                  setSignInLoading(false)
                })
              }} disabled={signInLoading}>
                {signInLoading ? <LoaderCircle size={16} className="spin" /> : <UserCheck size={16} />} {signInLoading ? fr.signingIn : fr.signIn}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

// New components for Phase 1 features

function Sidebar({ snapshot, run, open, view, onClose, onViewChange }: {
  snapshot: BrowserSnapshot | null
  run: BrowserStateProps['run']
  open: boolean
  view: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai'
  onClose: () => void
  onViewChange: (view: 'bookmarks' | 'history' | 'extensions' | 'downloads' | 'ai') => void
}) {
  if (!open) return null

  return (
    <aside className="sidebar" role="complementary" aria-label="Barre latérale">
      <div className="sidebar-header">
        <div className="sidebar-tabs">
          {([
            { id: 'bookmarks', label: fr.bookmarksTitle, icon: Bookmark },
            { id: 'history', label: fr.historyTitle, icon: History },
            { id: 'extensions', label: fr.extensionsTitle, icon: Puzzle },
            { id: 'downloads', label: fr.downloadsTitle, icon: Download },
            { id: 'ai', label: fr.aiTitle, icon: Bot },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`sidebar-tab ${view === id ? 'active' : ''}`}
              onClick={() => onViewChange(id)}
              title={label}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <button className="icon-button sidebar-close" onClick={onClose} aria-label={fr.closeSidebar}><X size={16} /></button>
      </div>
      <div className="sidebar-content">
        {view === 'bookmarks' && <SidebarBookmarks snapshot={snapshot} run={run} />}
        {view === 'history' && <SidebarHistory snapshot={snapshot} run={run} />}
        {view === 'extensions' && <SidebarExtensions snapshot={snapshot} run={run} />}
        {view === 'downloads' && <SidebarDownloads snapshot={snapshot} run={run} />}
        {view === 'ai' && <SidebarAI snapshot={snapshot} run={run} />}
      </div>
    </aside>
  )
}

function SidebarBookmarks({ snapshot, run }: { snapshot: BrowserSnapshot | null; run: BrowserStateProps['run'] }) {
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [search, setSearch] = useState('')
  const bookmarks = snapshot?.bookmarks ?? []
  const filtered = bookmarks.filter(b => `${b.title} ${b.url}`.toLowerCase().includes(search.toLowerCase()))

  const handleAdd = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !url.trim()) return
    void run(window.browser.addBookmark(title.trim(), url.trim())).then(success => {
      if (success) { setTitle(''); setUrl('') }
    })
  }

  return (
    <div className="sidebar-panel">
      <form className="sidebar-form" onSubmit={handleAdd}>
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder={fr.bookmarkNamePlaceholder} aria-label={fr.bookmarkNamePlaceholder} />
        <input value={url} onChange={e => setUrl(e.target.value)} placeholder={fr.bookmarkUrlPlaceholder} aria-label={fr.bookmarkUrlPlaceholder} type="url" />
        <button className="primary-button" type="submit"><Plus size={14} /> {fr.add}</button>
      </form>
      <div className="sidebar-search"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder={fr.searchBookmarksPlaceholder} aria-label={fr.searchBookmarksPlaceholder} /></div>
      <div className="sidebar-list">
        {filtered.length ? filtered.map(entry => (
          <div className="sidebar-item" key={entry.id}>
            <Bookmark size={16} className="muted-icon" />
            <div className="sidebar-item-main">
              <strong>{entry.title}</strong>
              <small>{entry.url}</small>
            </div>
            <button className="icon-button" onClick={() => void run(window.browser.removeBookmark(entry.id))} aria-label={fr.remove}><Trash2 size={13} /></button>
          </div>
        )) : <p className="sidebar-empty">{fr.noBookmarks}</p>}
      </div>
    </div>
  )
}

function SidebarHistory({ snapshot, run }: { snapshot: BrowserSnapshot | null; run: BrowserStateProps['run'] }) {
  const [search, setSearch] = useState('')
  const history = snapshot?.history ?? []
  const activeTabId = snapshot?.activeTabId ?? ''
  const filtered = history.filter(h => `${h.title} ${h.url}`.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="sidebar-panel">
      <div className="sidebar-search"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder={fr.searchHistoryPlaceholder} aria-label={fr.searchHistoryPlaceholder} /></div>
      <div className="sidebar-list">
        {filtered.length ? filtered.map(entry => (
          <button className="sidebar-item clickable" key={entry.id} onClick={() => void run(window.browser.navigate(activeTabId, entry.url))}>
            <Clock3 size={16} className="muted-icon" />
            <div className="sidebar-item-main">
              <strong>{entry.title}</strong>
              <small>{entry.url}</small>
              <time>{new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(entry.visitedAt)}</time>
            </div>
          </button>
        )) : <p className="sidebar-empty">{fr.historyEmpty}</p>}
      </div>
    </div>
  )
}

function SidebarExtensions({ snapshot, run }: { snapshot: BrowserSnapshot | null; run: BrowserStateProps['run'] }) {
  const extensions = snapshot?.extensions ?? []

  return (
    <div className="sidebar-panel">
      <div className="sidebar-list">
        {extensions.length ? extensions.map(entry => (
          <div className="sidebar-item" key={entry.id}>
            <Puzzle size={16} className="muted-icon" />
            <div className="sidebar-item-main">
              <strong>{entry.name}</strong>
              <small>v{entry.version}</small>
            </div>
            <span className={`status-pill ${entry.enabled ? 'enabled' : ''}`}>{entry.enabled ? fr.extensionEnabled : fr.extensionDisabled}</span>
            <button className="icon-button" onClick={() => void run(window.browser.toggleExtension(entry.id, !entry.enabled))} aria-label={entry.enabled ? fr.extensionDisable : fr.extensionEnable}>
              {entry.enabled ? <ToggleRight size={13} /> : <ToggleLeft size={13} />}
            </button>
            <button className="icon-button" onClick={() => void run(window.browser.removeExtension(entry.id))} aria-label={fr.remove}><Trash2 size={13} /></button>
          </div>
        )) : <p className="sidebar-empty">{fr.noExtensions}</p>}
      </div>
    </div>
  )
}

function SidebarDownloads({ snapshot, run }: { snapshot: BrowserSnapshot | null; run: BrowserStateProps['run'] }) {
  const downloads = snapshot?.downloads ?? []

  return (
    <div className="sidebar-panel">
      <div className="sidebar-list">
        {downloads.length ? downloads.map(entry => {
          const progress = entry.totalBytes ? Math.round(entry.receivedBytes / entry.totalBytes * 100) : 0
          return (
            <div className="sidebar-item download-item" key={entry.id}>
              <ArrowDownToLine size={16} className="muted-icon" />
              <div className="sidebar-item-main">
                <strong>{entry.filename}</strong>
                <small>{entry.state === 'completed' ? fr.stateCompleted : entry.state === 'progressing' ? `${progress}%` : entry.state === 'paused' ? `${fr.statePaused} ${progress}%` : entry.state === 'cancelled' ? fr.stateCancelled : fr.stateFailed}</small>
                {(entry.state === 'progressing' || entry.state === 'paused') && (
                  <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
                )}
              </div>
              <div className="sidebar-item-actions">
                {entry.state === 'progressing' && <button className="icon-button" onClick={() => void run(window.browser.pauseDownload(entry.id))}><Pause size={13} /></button>}
                {(entry.state === 'paused' || (entry.state === 'interrupted' && entry.resumable)) && <button className="icon-button" onClick={() => void run(window.browser.resumeDownload(entry.id))}><Play size={13} /></button>}
                {entry.state === 'completed' && <button className="icon-button" onClick={() => void run(window.browser.openDownload(entry.id))}><ExternalLink size={13} /></button>}
                {entry.state === 'completed' && <button className="icon-button" onClick={() => void run(window.browser.showDownloadInFolder(entry.id))}><FolderOpen size={13} /></button>}
                {entry.state === 'progressing' && <button className="icon-button" onClick={() => void run(window.browser.cancelDownload(entry.id))}><X size={13} /></button>}
              </div>
            </div>
          )
        }) : <p className="sidebar-empty">{fr.downloadsEmpty}</p>}
      </div>
    </div>
  )
}

function SidebarAI({ snapshot, run }: { snapshot: BrowserSnapshot | null; run: BrowserStateProps['run'] }) {
  const [query, setQuery] = useState('')
  const [response, setResponse] = useState('')
  const [loading, setLoading] = useState(false)

  const handleAsk = async (event: FormEvent) => {
    event.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    setResponse('')
    try {
      // This would call an AI API - for now show a placeholder
      setResponse(`${fr.aiResponsePrefix} "${query}" ${fr.aiResponseSuffix}`)
    } catch {
      setResponse(fr.aiError)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="sidebar-panel">
      <form className="sidebar-form" onSubmit={handleAsk}>
        <textarea
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={fr.aiPlaceholder}
          aria-label={fr.aiPlaceholder}
          rows={3}
          disabled={loading}
        />
        <button className="primary-button" type="submit" disabled={loading || !query.trim()}>
          {loading ? <LoaderCircle className="spin" size={14} /> : <Send size={14} />}
          {fr.aiAsk}
        </button>
      </form>
      {response && <div className="ai-response">{response}</div>}
    </div>
  )
}

// AI Page Component (full page version)
function AIPage({ snapshot, run, error, setError }: BrowserStateProps) {
  const [query, setQuery] = useState('')
  const [response, setResponse] = useState('')
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState<Array<{ question: string; answer: string }>>([])

  const handleAsk = async (event: FormEvent) => {
    event.preventDefault()
    if (!query.trim()) return
    const currentQuery = query.trim()
    setLoading(true)
    setResponse('')
    try {
      // This would call an AI API - for now show a placeholder
      const answer = `${fr.aiResponsePrefix} "${currentQuery}" ${fr.aiResponseSuffix}`
      setResponse(answer)
      setHistory(prev => [{ question: currentQuery, answer }, ...prev].slice(0, 10))
      setQuery('')
    } catch {
      setResponse(fr.aiError)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="page-card ai-page">
      <div className="page-title-row">
        <div>
          <p className="eyebrow">{fr.browserBadge}</p>
          <h1>{fr.aiTitle}</h1>
        </div>
      </div>
      <form className="ai-form" onSubmit={handleAsk}>
        <div className="ai-input-wrapper">
          <Bot size={22} className="ai-icon" />
          <textarea
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={fr.aiPlaceholder}
            aria-label={fr.aiPlaceholder}
            rows={4}
            disabled={loading}
            className="ai-input"
            autoFocus
          />
        </div>
        <button className="primary-button ai-submit" type="submit" disabled={loading || !query.trim()}>
          {loading ? <LoaderCircle className="spin" size={18} /> : <Send size={18} />}
          {fr.aiAsk}
        </button>
      </form>
      {response && (
        <div className="ai-response-card">
          <div className="ai-response-header">
            <span className="ai-response-label">{fr.aiResponsePrefix}</span>
          </div>
          <div className="ai-response-content">{response}</div>
        </div>
      )}
      {history.length > 0 && (
        <div className="ai-history">
          <h3>Historique</h3>
          <div className="ai-history-list">
            {history.map((item, index) => (
              <div key={index} className="ai-history-item">
                <div className="ai-history-question">
                  <HelpCircle size={14} /> {item.question}
                </div>
                <div className="ai-history-answer">{item.answer}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {error && <div className="inline-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Fermer"><X size={14} /></button></div>}
    </section>
  )
}

function TabSearchOverlay({ open, onClose, query, setQuery, results, run }: {
  open: boolean
  onClose: () => void
  query: string
  setQuery: (value: string) => void
  results: TabInfo[]
  run: BrowserStateProps['run']
}) {
  if (!open) return null

  return (
    <div className="overlay tab-search-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} role="dialog" aria-modal="true" aria-label={fr.tabSearchTitle}>
      <div className="tab-search-dialog">
        <div className="tab-search-header">
          <Command size={20} />
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={fr.tabSearchPlaceholder}
            aria-label={fr.tabSearchPlaceholder}
            onKeyDown={e => {
              if (e.key === 'Escape') onClose()
            }}
          />
          <kbd className="shortcut-hint">Esc</kbd>
        </div>
        <div className="tab-search-results">
          {results.length ? results.map((tab, index) => (
            <button
              key={tab.id}
              className="tab-search-result"
              onClick={() => { void run(window.browser.selectTab(tab.id)); onClose() }}
            >
              <span className="tab-search-favicon">
                {tab.favicon ? <img src={tab.favicon} alt="" width={16} height={16} /> : <Globe2 size={16} />}
              </span>
              <div className="tab-search-info">
                <strong>{tab.title || fr.newTab}</strong>
                <small>{tab.url}</small>
              </div>
              <kbd className="shortcut-hint">Enter</kbd>
            </button>
          )) : <p className="sidebar-empty">{fr.noTabsFound}</p>}
        </div>
      </div>
    </div>
  )
}

function ReaderModeButton({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <button
      className={`icon-button reader-mode-button ${active ? 'active' : ''}`}
      onClick={onToggle}
      aria-label={active ? fr.disableReaderMode : fr.enableReaderMode}
      title={active ? fr.disableReaderMode : fr.enableReaderMode}
    >
      <Type size={16} />
    </button>
  )
}

function FocusModeIndicator({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  if (!active) return null
  return (
    <div className="focus-mode-indicator">
      <span>{fr.focusModeActive}</span>
      <button className="icon-button" onClick={onToggle} aria-label={fr.disableFocusMode}><X size={14} /></button>
    </div>
  )
}

function SplitViewDivider({ active, tabId, onClose }: { active: boolean; tabId: string | null; onClose: () => void }) {
  if (!active) return null
  return (
    <div className="split-view-divider" role="separator" aria-label={fr.splitViewDivider}>
      <div className="split-view-handle" />
      <button className="icon-button split-view-close" onClick={onClose} aria-label={fr.closeSplitView}><X size={14} /></button>
    </div>
  )
}

function TabPerformanceIndicators({ performance }: { performance: TabPerformance[] }) {
  if (!performance.length) return null
  return (
    <div className="tab-performance-bar" role="region" aria-label={fr.tabPerformance}>
      {performance.map(perf => (
        <div key={perf.tabId} className="tab-performance-item">
          <span className="perf-label">{perf.title.slice(0, 20)}</span>
          <div className="perf-meters">
            <div className="perf-meter" title={`${fr.memory}: ${(perf.memoryUsage / 1024 / 1024).toFixed(1)} MB`}>
              <span style={{ width: `${Math.min(perf.memoryUsage / 1024 / 1024 / 500 * 100, 100)}%` }} />
            </div>
            <div className="perf-meter" title={`${fr.cpu}: ${perf.cpuUsage.toFixed(1)}%`}>
              <span style={{ width: `${Math.min(perf.cpuUsage, 100)}%` }} />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function ShortcutsHintOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null

  const shortcuts = [
    { keys: ['Ctrl', 'T'], action: fr.newTab },
    { keys: ['Ctrl', 'Shift', 'N'], action: fr.privateWindow },
    { keys: ['Ctrl', 'W'], action: fr.closeTab },
    { keys: ['Ctrl', 'Shift', 'T'], action: fr.reopenTab },
    { keys: ['Ctrl', 'Tab'], action: fr.nextTab },
    { keys: ['Ctrl', 'Shift', 'Tab'], action: fr.prevTab },
    { keys: ['Ctrl', '1-9'], action: fr.selectTab },
    { keys: ['Ctrl', 'L'], action: fr.focusAddress },
    { keys: ['Ctrl', 'K'], action: fr.openPalette },
    { keys: ['Ctrl', 'Shift', 'A'], action: fr.tabSearch },
    { keys: ['Ctrl', 'Shift', '/'], action: fr.shortcutsHint },
    { keys: ['F11'], action: fr.fullscreen },
    { keys: ['Ctrl', '+'], action: fr.zoomIn },
    { keys: ['Ctrl', '-'], action: fr.zoomOut },
    { keys: ['Ctrl', '0'], action: fr.zoomReset },
    { keys: ['Ctrl', 'P'], action: fr.print },
    { keys: ['Ctrl', 'F'], action: fr.find },
    { keys: ['Ctrl', 'D'], action: fr.bookmark },
    { keys: ['Ctrl', 'Shift', 'D'], action: fr.bookmarkAll },
    { keys: ['Ctrl', 'J'], action: fr.downloads },
    { keys: ['Ctrl', 'H'], action: fr.history },
    { keys: ['Ctrl', 'Shift', 'Del'], action: fr.clearData },
  ]

  return (
    <div className="overlay shortcuts-hint-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} role="dialog" aria-modal="true" aria-label={fr.shortcutsHintTitle}>
      <div className="shortcuts-hint-dialog">
        <div className="shortcuts-hint-header">
          <h2>{fr.shortcutsHintTitle}</h2>
          <button className="icon-button" onClick={onClose} aria-label={fr.close}><X size={18} /></button>
        </div>
        <div className="shortcuts-hint-grid">
          {shortcuts.map(({ keys, action }, index) => (
            <div key={index} className="shortcut-hint-row">
              <span className="shortcut-keys">
                {keys.map((key, i) => (
                  <React.Fragment key={i}>
                    <kbd>{key}</kbd>
                    {i < keys.length - 1 && <span className="key-separator">+</span>}
                  </React.Fragment>
                ))}
              </span>
              <span className="shortcut-action">{action}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function RecentlyClosedMenu({ tabs, onReopen, onClear }: { tabs: RecentlyClosedTab[]; onReopen: (tab: RecentlyClosedTab) => void; onClear: () => void }) {
  return (
    <div className="recently-closed-menu">
      <div className="recently-closed-header">
        <h3>{fr.recentlyClosed}</h3>
        {tabs.length > 0 && <button className="text-button" onClick={onClear}>{fr.clearAll}</button>}
      </div>
      {tabs.length ? tabs.map(tab => (
        <button
          key={tab.id}
          className="recently-closed-item"
          onClick={() => onReopen(tab)}
        >
          <Globe2 size={16} className="muted-icon" />
          <div className="recently-closed-info">
            <strong>{tab.title}</strong>
            <small>{tab.url}</small>
          </div>
          <time>{new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(tab.closedAt)}</time>
        </button>
      )) : <p className="sidebar-empty">{fr.noRecentlyClosed}</p>}
    </div>
  )
}

function TabGroupsUI({ groups, tabs, activeTabId, onCreateGroup, onAddToGroup, onRemoveFromGroup, onToggleGroup, onDeleteGroup, onRenameGroup }: {
  groups: TabGroup[]
  tabs: TabInfo[]
  activeTabId: string | undefined
  onCreateGroup: () => void
  onAddToGroup: (tabId: string, groupId: string) => void
  onRemoveFromGroup: (tabId: string) => void
  onToggleGroup: (groupId: string) => void
  onDeleteGroup: (groupId: string) => void
  onRenameGroup: (groupId: string) => void
}) {
  if (!groups.length) return null

  const tabsByGroup = new Map<string, TabInfo[]>()
  tabs.forEach(tab => {
    if (tab.groupId) {
      const groupTabs = tabsByGroup.get(tab.groupId) || []
      groupTabs.push(tab)
      tabsByGroup.set(tab.groupId, groupTabs)
    }
  })

  return (
    <div className="tab-groups-bar" role="group" aria-label={fr.tabGroups}>
      {groups.map(group => {
        const groupTabs = tabsByGroup.get(group.id) || []
        const isActive = groupTabs.some(t => t.id === activeTabId)
        return (
          <React.Fragment key={group.id}>
            <div className={`tab-group ${group.collapsed ? 'collapsed' : ''} ${isActive ? 'active' : ''}`} style={{ '--group-color': group.color } as React.CSSProperties}>
              <button className="tab-group-header" onClick={() => onToggleGroup(group.id)}>
                <span className="tab-group-color" style={{ backgroundColor: group.color }} />
                <span className="tab-group-title">{group.title}</span>
                <span className="tab-group-count">{groupTabs.length}</span>
                {group.collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </button>
              {!group.collapsed && (
                <div className="tab-group-tabs">
                  {groupTabs.map(tab => (
                    <div
                      key={tab.id}
                      className={`tab ${tab.id === activeTabId ? 'active' : ''} ${tab.pinned ? 'pinned' : ''}`}
                      onClick={() => void window.browser.selectTab(tab.id)}
                    >
                      {tab.loading ? <LoaderCircle className="spin" size={14} /> : tab.pinned ? <Pin size={13} /> : <Globe2 size={14} />}
                      <span className="tab-title">{tab.title || fr.newTab}</span>
                      <button className="icon-button tab-close" onClick={(e) => { e.stopPropagation(); void window.browser.closeTab(tab.id) }}><X size={13} /></button>
                    </div>
                  ))}
                </div>
              )}
              <div className="tab-group-actions">
                <button className="icon-button" onClick={(e) => { e.stopPropagation(); onRenameGroup(group.id) }} title={fr.renameGroup}><Edit2 size={14} /></button>
                <button className="icon-button" onClick={(e) => { e.stopPropagation(); onDeleteGroup(group.id) }} title={fr.deleteGroup}><Trash2 size={14} /></button>
              </div>
            </div>
          </React.Fragment>
        )
      })}
      <button className="icon-button create-group" onClick={onCreateGroup} title={fr.createGroup}><FolderPlus size={16} /></button>
    </div>
  )
}
