// ============================================================================
// ACE Browser - Shared Contracts (Single Source of Truth)
// Extracted from electron/src/shared/contracts.ts
// Used by both Rust backend (via serde) and TypeScript frontend
// ============================================================================

// --- Core Enums & Types ---

export type Theme = 'system' | 'light' | 'dark';
export type SearchEngine = 'google' | 'duckduckgo' | 'brave' | 'bing' | 'startpage' | 'ecosia' | 'qwant';
export type Density = 'compact' | 'normal' | 'comfortable';
export type AccentColor = string; // hex color
export type PermissionType = 'media' | 'geolocation' | 'notifications' | 'clipboard-read' | 'clipboard-sanitized-write';
export type PermissionDecision = 'ask' | 'allow' | 'block';
export type DownloadState = 'progressing' | 'completed' | 'cancelled' | 'interrupted';
export type TabStatus = 'loading' | 'loaded' | 'error' | 'crashed';
export type WindowType = 'normal' | 'private';

// --- Settings ---

export interface NTPBackground {
  type: 'gradient' | 'solid' | 'image';
  value: string;
  position?: string;
  size?: string;
}

export interface BrowserSettings {
  theme: Theme;
  searchEngine: SearchEngine;
  homePage: string;
  showBookmarksBar: boolean;
  clearDataOnExit: boolean;
  httpsOnly: boolean;
  density: Density;
  accentColor: AccentColor;
  verticalTabs: boolean;
  adaptiveToolbar: boolean;
  focusMode: boolean;
  readerModeEnabled: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  sidebarOpen: boolean;
  sidebarView: 'bookmarks' | 'history' | 'downloads' | 'extensions' | 'settings';
  permissions: Record<string, Record<PermissionType, PermissionDecision>>;
  ntpBackground: NTPBackground;
}

// --- Tab & Window Management ---

export interface TabInfo {
  id: string;
  windowId: string;
  title: string;
  url: string;
  favicon?: string;
  status: TabStatus;
  isActive: boolean;
  isPinned: boolean;
  isPrivate: boolean;
  groupId?: string;
  zoomFactor: number;
  muted: boolean;
  loadingProgress: number;
  canGoBack: boolean;
  canGoForward: boolean;
  lastAccessed: number;
  createdAt: number;
}

export interface WindowState {
  id: string;
  type: WindowType;
  bounds: { x: number; y: number; width: number; height: number; maximized: boolean };
  tabIds: string[];
  activeTabId?: string;
  isFocused: boolean;
  createdAt: number;
}

export interface TabGroup {
  id: string;
  title: string;
  color: string;
  collapsed: boolean;
  tabIds: string[];
  windowId: string;
  createdAt: number;
  updatedAt: number;
}

export interface SplitViewState {
  id: string;
  windowId: string;
  tabIds: [string, string]; // exactly 2 tabs
  orientation: 'horizontal' | 'vertical';
  ratios: [number, number]; // sum = 1
  activeTabId: string;
}

export interface RecentlyClosedTab {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  groupId?: string;
  closedAt: number;
  windowType: WindowType;
}

// --- Data Entities ---

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  folderId?: string;
  orderIndex: number;
  createdAt: number;
}

export interface BookmarkFolder {
  id: string;
  title: string;
  parentId?: string;
  orderIndex: number;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  title: string;
  url: string;
  visitedAt: number;
  visitCount: number;
  windowType: WindowType;
}

export interface DownloadEntry {
  id: string;
  filename: string;
  path: string;
  url: string;
  referrer?: string;
  mimeType?: string;
  receivedBytes: number;
  totalBytes: number;
  state: DownloadState;
  startTime: number;
  endTime?: number;
  error?: string;
  windowType: WindowType;
}

export interface PasswordEntry {
  id: string;
  origin: string;
  username: string;
  // password is encrypted, not exposed via API
  createdAt: number;
  updatedAt: number;
}

export interface ExtensionEntry {
  id: string;
  name: string;
  version: string;
  path: string;
  enabled: boolean;
  manifest?: ExtensionManifest;
  permissions?: string[];
}

export interface ExtensionManifest {
  manifest_version: 3;
  name: string;
  version: string;
  description?: string;
  permissions?: string[];
  host_permissions?: string[];
  background?: { service_worker: string };
  content_scripts?: ContentScript[];
  action?: { default_popup: string; default_title: string };
  icons?: Record<string, string>;
}

export interface ContentScript {
  matches: string[];
  js?: string[];
  css?: string[];
  run_at?: 'document_start' | 'document_end' | 'document_idle';
  all_frames?: boolean;
}

export interface ShortcutEntry {
  id: string;
  title: string;
  url: string;
  icon?: string;
  orderIndex: number;
}

export interface OAuthToken {
  id: string;
  provider: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
  userId?: string;
  userEmail?: string;
  userName?: string;
  userPicture?: string;
}

export interface SyncMetadata {
  key: string;
  value: string;
  updatedAt: number;
}

export interface PermissionEntry {
  origin: string;
  permission: PermissionType;
  granted: boolean; // true = allow, false = block (ask = not stored)
  createdAt: number;
  updatedAt: number;
}

// --- IPC / Command Types ---

export interface CreateTabArgs {
  url?: string;
  private?: boolean;
  windowId?: string;
  groupId?: string;
  index?: number;
  active?: boolean;
}

export interface NavigateTabArgs {
  tabId: string;
  url: string;
  force?: boolean; // bypass URL validation
}

export interface UpdateTabArgs {
  tabId: string;
  title?: string;
  favicon?: string;
  status?: TabStatus;
  url?: string;
  canGoBack?: boolean;
  canGoForward?: boolean;
  loadingProgress?: number;
  zoomFactor?: number;
  muted?: boolean;
}

export interface MoveTabArgs {
  tabId: string;
  targetWindowId: string;
  index?: number;
}

export interface CreateWindowArgs {
  type?: WindowType;
  bounds?: { x?: number; y?: number; width?: number; height?: number; maximized?: boolean };
  tab?: CreateTabArgs;
}

export interface BookmarkArgs {
  title: string;
  url: string;
  folderId?: string;
}

export interface BookmarkFolderArgs {
  title: string;
  parentId?: string;
}

export interface HistoryArgs {
  title: string;
  url: string;
  windowType?: WindowType;
}

export interface DownloadArgs {
  filename: string;
  path: string;
  url: string;
  referrer?: string;
  mimeType?: string;
  totalBytes?: number;
  windowType: WindowType;
}

export interface PasswordArgs {
  origin: string;
  username: string;
  password: string; // plaintext, will be encrypted
}

export interface PermissionArgs {
  origin: string;
  permission: PermissionType;
  decision: PermissionDecision;
}

export interface SyncArgs {
  provider: string;
  data: Record<string, unknown>;
}

export interface SettingsUpdateArgs {
  key: keyof BrowserSettings;
  value: string | boolean | object;
}

// --- Events (Frontend ← Backend) ---

export interface TabCreatedEvent {
  tab: TabInfo;
}

export interface TabUpdatedEvent {
  tabId: string;
  updates: Partial<TabInfo>;
}

export interface TabClosedEvent {
  tabId: string;
  windowId: string;
  wasActive: boolean;
}

export interface TabActivatedEvent {
  tabId: string;
  windowId: string;
}

export interface WindowCreatedEvent {
  window: WindowState;
}

export interface WindowClosedEvent {
  windowId: string;
}

export interface WindowFocusedEvent {
  windowId: string;
}

export interface DownloadProgressEvent {
  downloadId: string;
  receivedBytes: number;
  totalBytes: number;
  state: DownloadState;
}

export interface PermissionRequestEvent {
  requestId: string;
  origin: string;
  permission: PermissionType;
  callback: (granted: boolean) => void;
}

export interface ShortcutEvent {
  action: string;
}

// --- Snapshots (for session restore) ---

export interface BrowserSnapshot {
  version: number;
  timestamp: number;
  windows: WindowState[];
  tabs: TabInfo[];
  tabGroups: TabGroup[];
  splitViews: SplitViewState[];
  activeWindowId?: string;
}

export interface SessionData {
  snapshot: BrowserSnapshot;
  recentlyClosed: RecentlyClosedTab[];
}

// --- API Response Wrappers ---

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// --- URL Validation (shared with Rust) ---

export interface URLValidationResult {
  valid: boolean;
  reason?: string;
  sanitizedUrl?: string;
}

export const URL_VALIDATION_CONFIG = {
  allowedProtocols: ['http:', 'https:', 'file:', 'browser:', 'chrome:', 'about:', 'data:', 'blob:'],
  blockedHosts: [
    'localhost',
    '127.0.0.1',
    '::1',
    '0.0.0.0',
    '169.254.169.254', // AWS metadata
    'metadata.google.internal', // GCP metadata
    '169.254.169.254', // Azure metadata
  ],
  blockedCIDR: [
    '10.0.0.0/8',
    '172.16.0.0/12',
    '192.168.0.0/16',
    '127.0.0.0/8',
    '169.254.0.0/16',
    '::1/128',
    'fe80::/10',
    'fc00::/7',
  ],
} as const;