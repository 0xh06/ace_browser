// ========================================
// WASM MODULE LOADER
// ========================================
let wasmReady = false;
let wasmModule = null;

/**
 * Initialize the WASM module
 * Will fallback to pure JS implementations if WASM fails to load
 */
async function initWasm() {
    try {
        // Load the WASM module - path will be /pkg/browser_wasm.js after wasm-pack build
        const module = await import('/pkg/browser_wasm.js');
        await module.default();
        wasmModule = module;
        wasmReady = true;
        console.log('[WASM] Module loaded successfully');
    } catch (error) {
        console.warn('[WASM] Failed to load WASM module, falling back to JS:', error);
        wasmReady = false;
    }
}

/**
 * WASM-optimized number formatting with JS fallback
 */
function formatNumberWasm(num) {
    if (wasmReady && wasmModule && typeof wasmModule.format_number === 'function') {
        return wasmModule.format_number(num);
    }
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
}

/**
 * WASM-optimized analytics sanitization with JS fallback
 */
function sanitizeAnalyticsEventWasm(event, sessionId, currentPathname, currentReferrer) {
    if (wasmReady && wasmModule && typeof wasmModule.sanitize_analytics_event === 'function') {
        try {
            const eventJson = JSON.stringify(event);
            const resultJson = wasmModule.sanitize_analytics_event(
                eventJson,
                sessionId,
                currentPathname,
                currentReferrer
            );
            return JSON.parse(resultJson);
        } catch (error) {
            console.warn('[WASM] sanitize_analytics_event failed, falling back to JS:', error);
        }
    }
    // JS fallback - inline implementation
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
        return null;
    }

    const allowedTypes = new Set(['page_view', 'download_click', 'language_change', 'theme_toggle']);
    const allowedPlatforms = new Set(['win', 'mac', 'linux']);
    const allowedLanguages = new Set(['fr', 'en', 'es']);
    const allowedThemes = new Set(['light', 'dark']);

    const sanitized = {
        type: event.type,
        sessionId: sessionId,
        timestamp: event.timestamp || Date.now(),
        url: currentPathname,
        referrer: currentReferrer || null,
    };

    if (!allowedTypes.has(sanitized.type)) return null;

    if (event.platform && typeof event.platform === 'string' && allowedPlatforms.has(event.platform)) {
        sanitized.platform = event.platform;
    }
    if (event.language && typeof event.language === 'string' && allowedLanguages.has(event.language)) {
        sanitized.language = event.language;
    }
    if (event.theme && typeof event.theme === 'string' && allowedThemes.has(event.theme)) {
        sanitized.theme = event.theme;
    }

    return sanitized;
}

/**
 * WASM-optimized nested translation with JS fallback
 */
function getNestedTranslationWasm(locales, path) {
    if (wasmReady && wasmModule && typeof wasmModule.get_nested_translation === 'function') {
        try {
            const localesJson = JSON.stringify(locales);
            return wasmModule.get_nested_translation(localesJson, path);
        } catch (error) {
            console.warn('[WASM] get_nested_translation failed, falling back to JS:', error);
        }
    }
    // JS fallback
    return path.split('.').reduce((current, key) => current?.[key], locales) || path;
}

/**
 * WASM-optimized stats formatting with JS fallback
 */
function formatStatsWasm(stats) {
    if (wasmReady && wasmModule && typeof wasmModule.format_stats === 'function') {
        try {
            const statsJson = JSON.stringify(stats);
            const resultJson = wasmModule.format_stats(statsJson);
            return JSON.parse(resultJson);
        } catch (error) {
            console.warn('[WASM] format_stats failed, falling back to JS:', error);
        }
    }
    // JS fallback
    return {
        total_downloads: formatNumberWasm(stats.total_downloads || 0),
        total_visitors: formatNumberWasm(stats.total_visitors || 0),
        active_users: formatNumberWasm(stats.active_users || 0),
    };
}

/**
 * WASM-optimized platform mapping with JS fallback
 */
function mapDisplayPlatformToCodeWasm(displayPlatform) {
    if (wasmReady && wasmModule && typeof wasmModule.map_display_platform_to_code === 'function') {
        return wasmModule.map_display_platform_to_code(displayPlatform);
    }
    // JS fallback
    const platformMap = {
        'WIN x64': 'win',
        'MAC ARM64': 'mac',
        'LINUX AppImage': 'linux'
    };
    return platformMap[displayPlatform] || 'linux';
}

// ========================================
// I18N SYSTEM
// ========================================
const SUPPORTED_LANGUAGES = ['fr', 'en', 'es'];
const DEFAULT_LANGUAGE = 'fr';

// Countries where Spanish should be auto-detected
const SPANISH_SPeaking_COUNTRIES = ['CL', 'ES', 'MX', 'AR', 'CO', 'PE', 'VE', 'EC', 'UY', 'PY', 'BO'];

let currentLang = DEFAULT_LANGUAGE;
let locales = {};

/**
 * Detects the user's preferred language from browser settings
 * Priority: Server-initialized > localStorage > browser language > geolocation > default
 */
function detectPreferredLanguage() {
    // 1. Check server-initialized language (from Accept-Language header)
    if (window.__INITIAL_LANG__ && SUPPORTED_LANGUAGES.includes(window.__INITIAL_LANG__)) {
        return window.__INITIAL_LANG__;
    }

    // 2. Check localStorage (user's previous selection - takes precedence)
    const savedLang = localStorage.getItem('preferred-language');
    if (savedLang && SUPPORTED_LANGUAGES.includes(savedLang)) {
        return savedLang;
    }

    // 3. Check browser's language preference (navigator.language)
    const browserLang = navigator.language || navigator.userLanguage;
    if (browserLang) {
        const langCode = browserLang.split('-')[0].toLowerCase();
        if (SUPPORTED_LANGUAGES.includes(langCode)) {
            return langCode;
        }
        // Handle Spanish variants (es-CL, es-MX, etc.)
        if (browserLang.toLowerCase().startsWith('es')) {
            return 'es';
        }
    }

    // 4. Geolocation fallback for Spanish-speaking countries
    const geoCountry = localStorage.getItem('geo-country');
    if (geoCountry) {
        const countryUpper = geoCountry.toUpperCase();
        if (SPANISH_SPeaking_COUNTRIES.includes(countryUpper)) {
            return 'es';
        }
    }

    // 5. Fallback to default language
    return DEFAULT_LANGUAGE;
}

async function loadLocale(lang) {
    try {
        const response = await fetch(`/api/locales/${lang}`);
        if (!response.ok) throw new Error('Failed to load locale');
        locales = await response.json();
        currentLang = lang;
        // Persist language preference to localStorage for future visits
        localStorage.setItem('preferred-language', lang);
        applyTranslations();
        updateMetaTags();
        updateJsonLd();
        document.documentElement.lang = lang;
        updateLangSwitcher();
        return true;
    } catch (err) {
        console.error('Failed to load locale:', err);
        return false;
    }
}

function applyTranslations() {
    // Elements with data-i18n-html attribute (for HTML content) - check first to avoid override
    document.querySelectorAll('[data-i18n-html]').forEach(el => {
        const key = el.dataset.i18nHtml;
        const translation = getNestedTranslationWasm(locales, key);
        if (translation) {
            el.innerHTML = translation;
        }
    });

    // Elements with data-i18n attribute
    document.querySelectorAll('[data-i18n]').forEach(el => {
        // Skip if already handled by data-i18n-html
        if (el.hasAttribute('data-i18n-html')) return;

        const key = el.dataset.i18n;
        const translation = getNestedTranslationWasm(locales, key);
        if (translation) {
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.placeholder = translation;
            } else {
                el.textContent = translation;
            }
        }
    });
}

function applyTranslations() {
    // Elements with data-i18n-html attribute (for HTML content) - check first to avoid override
    document.querySelectorAll('[data-i18n-html]').forEach(el => {
        const key = el.dataset.i18nHtml;
        const translation = getNestedTranslation(locales, key);
        if (translation) {
            el.innerHTML = translation;
        }
    });

    // Elements with data-i18n attribute
    document.querySelectorAll('[data-i18n]').forEach(el => {
        // Skip if already handled by data-i18n-html
        if (el.hasAttribute('data-i18n-html')) return;

        const key = el.dataset.i18n;
        const translation = getNestedTranslation(locales, key);
        if (translation) {
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.placeholder = translation;
            } else {
                el.textContent = translation;
            }
        }
    });
}

function updateMetaTags() {
    if (!locales.meta) return;

    const metaTags = {
        'description': locales.meta.description,
        'og:title': locales.meta.ogTitle,
        'og:description': locales.meta.ogDescription,
        'twitter:title': locales.meta.twitterTitle,
        'twitter:description': locales.meta.twitterDescription,
    };

    Object.entries(metaTags).forEach(([name, content]) => {
        let selector = `meta[name="${name}"]`;
        if (name.startsWith('og:') || name.startsWith('twitter:')) {
            selector = `meta[property="${name}"]`;
        }
        const meta = document.querySelector(selector);
        if (meta && content) {
            meta.setAttribute('content', content);
        }
    });

    // Update document title
    if (locales.meta.title) {
        document.title = locales.meta.title;
    }
}

function updateJsonLd() {
    const script = document.querySelector('script[type="application/ld+json"]');
    if (script && locales.jsonLd) {
        script.textContent = JSON.stringify(locales.jsonLd, null, 2);
    }
}

function updateLangSwitcher() {
    const langCode = document.querySelector('.lang-code');
    const langBtn = document.querySelector('.lang-btn');
    if (langCode) langCode.textContent = currentLang.toUpperCase();
    if (langBtn) langBtn.setAttribute('aria-label', `Current language: ${locales.langNames?.[currentLang] || currentLang}`);
}


// ========================================
// THEME TOGGLE
// ========================================
function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = savedTheme || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
    updateThemeToggle(theme);
}

function updateThemeToggle(theme) {
    const toggle = document.querySelector('.theme-toggle');
    if (toggle) {
        toggle.setAttribute('aria-pressed', theme === 'dark');
    }
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    updateThemeToggle(newTheme);
}

document.addEventListener('click', (e) => {
    if (e.target.closest('.theme-toggle')) {
        const wasDark = document.documentElement.getAttribute('data-theme') === 'dark';
        toggleTheme();
        // Track theme change - send new theme after toggle (wasDark was old state)
        sendAnalytics('theme_toggle', { theme: wasDark ? 'light' : 'dark' });
    }
});


// ========================================
// PRIVACY-FIRST ANALYTICS (Client-side sanitization matches server)
// ========================================
const ANALYTICS_ENDPOINT = '/api/analytics';
const SESSION_ID = crypto.randomUUID();
let pageViewSent = false;

// Client-side sanitization to match server-side validation
function sanitizeAnalyticsEvent(event) {
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
        return null;
    }

    const allowedTypes = new Set(['page_view', 'download_click', 'language_change', 'theme_toggle']);
    const allowedPlatforms = new Set(['win', 'mac', 'linux']);
    const allowedLanguages = new Set(['fr', 'en', 'es']);
    const allowedThemes = new Set(['light', 'dark']);

    const sanitized = {
        type: event.type,
        sessionId: SESSION_ID,
        timestamp: event.timestamp || Date.now(),
        url: window.location.pathname,
        referrer: document.referrer || null,
    };

    // Validate type
    if (!allowedTypes.has(sanitized.type)) {
        return null;
    }

    // Only include safe, validated fields
    if (event.platform && typeof event.platform === 'string' && allowedPlatforms.has(event.platform)) {
        sanitized.platform = event.platform;
    }
    if (event.language && typeof event.language === 'string' && allowedLanguages.has(event.language)) {
        sanitized.language = event.language;
    }
    if (event.theme && typeof event.theme === 'string' && allowedThemes.has(event.theme)) {
        sanitized.theme = event.theme;
    }

    // Validate URL and referrer are safe
    try {
        if (event.url) {
            const url = new URL(event.url, window.location.origin);
            sanitized.url = url.pathname;
        }
    } catch (e) {
        // Invalid URL - use current pathname
    }

    try {
        if (event.referrer) {
            const url = new URL(event.referrer);
            sanitized.referrer = url.origin;
        }
    } catch (e) {
        // Invalid referrer - keep null
    }

    return sanitized;
}

async function sendAnalytics(eventName, data = {}) {
    if (document.documentElement.hasAttribute('data-analytics-disabled')) return;

    try {
        // Sanitize the event data using WASM-optimized function
        const eventData = sanitizeAnalyticsEventWasm(
            { type: eventName, ...data },
            SESSION_ID,
            window.location.pathname,
            document.referrer || ''
        );

        if (!eventData) {
            console.debug('Analytics event rejected by client-side validation:', eventName);
            return;
        }

        const csrfToken = getCsrfToken();
        const headers = {
            'Content-Type': 'application/json',
        };

        // Add CSRF token for analytics endpoint (now protected)
        if (csrfToken) {
            headers['X-CSRF-Token'] = csrfToken;
        }

        await fetch(ANALYTICS_ENDPOINT, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(eventData),
            keepalive: true,
            credentials: 'include', // Include cookies for CSRF
        });
    } catch (err) {
        // Silently fail - analytics should never break UX
        console.debug('Analytics send failed:', err);
    }
}

function trackPageView() {
    if (pageViewSent) return;
    pageViewSent = true;
    sendAnalytics('page_view');
}

// Platform mapping from display names to server-acceptable values (WASM-optimized)
function mapDisplayPlatformToCode(displayPlatform) {
    return mapDisplayPlatformToCodeWasm(displayPlatform);
}

function trackDownload(platform, version) {
    sendAnalytics('download_click', { platform, version });
}

// Track page view on load
trackPageView();

// Track navigation clicks - removed extension_click tracking as it's not in server allowlist
// Analytics types 'extension_click' and 'nav_click' are rejected by server-side sanitization

// Track download button clicks
document.addEventListener('click', (e) => {
    const btn = e.target.closest('.download-card .btn-primary');
    if (btn) {
        const card = btn.closest('.download-card');
        const displayPlatform = card?.querySelector('.download-platform')?.textContent?.trim();
        const platform = mapDisplayPlatformToCode(displayPlatform);
        const version = card?.querySelector('.download-version')?.textContent?.trim();
        trackDownload(platform, version);
    }
});


// ========================================
// SERVICE WORKER REGISTRATION
// ========================================
async function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        try {
            const registration = await navigator.serviceWorker.register('/sw.js');
            console.log('Service Worker registered:', registration.scope);

            registration.addEventListener('updatefound', () => {
                const newWorker = registration.installing;
                newWorker.addEventListener('statechange', () => {
                    if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                        showUpdateAvailable();
                    }
                });
            });
        } catch (err) {
            console.error('Service Worker registration failed:', err);
        }
    }
}

function showUpdateAvailable() {
    const banner = document.createElement('div');
    banner.style.cssText = `
        position: fixed;
        bottom: var(--space-lg);
        left: var(--space-lg);
        right: var(--space-lg);
        max-width: 400px;
        margin: 0 auto;
        padding: var(--space-md) var(--space-lg);
        background: var(--bg-elevated);
        border: 1px solid var(--accent);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-lg);
        z-index: var(--z-toast);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-md);
        animation: fadeUp var(--transition-slow) ease-out;
    `;
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    banner.innerHTML = `
        <span style="font-size: var(--text-small); color: var(--fg-primary);">A new version is available!</span>
        <button class="btn btn-primary btn-sm" type="button" data-action="reload">Refresh</button>
    `;
    banner.querySelector('[data-action="reload"]').addEventListener('click', () => {
        window.location.reload();
    });
    document.body.appendChild(banner);
}


// ========================================
// CSRF TOKEN MANAGEMENT
// ========================================
let csrfToken = null;

async function fetchCsrfToken() {
    try {
        const response = await fetch('/api/csrf-token', { credentials: 'include' });
        if (response.ok) {
            const data = await response.json();
            csrfToken = data.csrfToken;
        }
    } catch (err) {
        console.error('Failed to fetch CSRF token:', err);
    }
}

async function trackVisit() {
    try {
        const response = await fetch('/api/visit', { method: 'POST' });
        if (!response.ok) {
            throw new Error(`Visit request failed with status ${response.status}`);
        }
    } catch (error) {
        console.error('Failed to track visit:', error);
    }
}

function getCsrfToken() {
    return csrfToken;
}

// Add CSRF token to fetch requests (same-origin only to prevent leakage)
const originalFetch = window.fetch;
window.fetch = async function(url, options = {}) {
    // Only add CSRF token for same-origin requests
    let requestUrl;
    try {
        requestUrl = new URL(url, window.location.origin);
    } catch (e) {
        // Invalid URL, don't add CSRF token
        return originalFetch(url, options);
    }

    const isSameOrigin = requestUrl.origin === window.location.origin;

    // Only add CSRF token for same-origin mutating requests
    if (isSameOrigin && options.method && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(options.method.toUpperCase())) {
        if (!options.headers) options.headers = {};
        const headers = new Headers(options.headers);
        if (csrfToken) {
            headers.set('X-CSRF-Token', csrfToken);
        }
        options.headers = headers;
        // Ensure credentials are included for same-origin requests
        options.credentials = 'include';
    }
    return originalFetch(url, options);
};


// ========================================
// MOBILE MENU
// ========================================
function initMobileMenu() {
    const menuBtn = document.querySelector('.mobile-menu-btn');
    const navLinks = document.querySelector('.nav-links');

    if (menuBtn && navLinks) {
        menuBtn.addEventListener('click', () => {
            const isOpen = navLinks.classList.toggle('open');
            menuBtn.classList.toggle('open');
            menuBtn.setAttribute('aria-expanded', isOpen);
            navLinks.setAttribute('aria-hidden', !isOpen);
            document.body.style.overflow = isOpen ? 'hidden' : '';
        });

        // Close menu when clicking a link
        navLinks.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                navLinks.classList.remove('open');
                menuBtn.classList.remove('open');
                menuBtn.setAttribute('aria-expanded', 'false');
                navLinks.setAttribute('aria-hidden', 'true');
                document.body.style.overflow = '';
            });
        });

        // Close menu on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && navLinks.classList.contains('open')) {
                navLinks.classList.remove('open');
                menuBtn.classList.remove('open');
                menuBtn.setAttribute('aria-expanded', 'false');
                navLinks.setAttribute('aria-hidden', 'true');
                document.body.style.overflow = '';
            }
        });
    }
}


// ========================================
// SMOOTH SCROLL
// ========================================
function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            const targetId = this.getAttribute('href');
            if (targetId === '#') return;

            const target = document.querySelector(targetId);
            if (target) {
                e.preventDefault();
                const navHeight = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 64;
                const targetPosition = target.getBoundingClientRect().top + window.pageYOffset - navHeight;
                window.scrollTo({ top: targetPosition, behavior: 'smooth' });
            }
        });
    });
}


// ========================================
// DOWNLOAD HANDLING
// ========================================
async function handleDownload(e) {
    const btn = e.target.closest('.download-card .btn-primary');
    if (!btn) return;

    const card = btn.closest('.download-card');

    // Get platform from data-platform attribute first (relying on server validation)
    // Falls back to parsing text content with robust matching
    let platform = card?.dataset.platform?.toLowerCase().replace(' ', '_') || '';

    // Map platform identifiers to server-accepted values
    const platformMap = {
        'win_x64': 'win',
        'mac_arm64': 'mac',
        'linux_appimage': 'linux'
    };
    platform = platformMap[platform] || '';

    // Prevent multiple clicks
    if (btn.classList.contains('loading')) return;
    btn.classList.add('loading');

    try {
        if (!platform) {
            throw new Error('Could not determine platform');
        }

        const downloadUrl = `/api/download?platform=${platform}`;

        const response = await fetch(downloadUrl, {
            method: 'GET',
            credentials: 'include', // Include CSRF cookie
        });

        if (response.ok) {
            // Try to download as binary file first
            const contentType = response.headers.get('Content-Type') || '';
            const contentDisposition = response.headers.get('Content-Disposition') || '';

            if (contentType.includes('application/') || contentType.includes('image/') || contentDisposition.includes('attachment')) {
                // Serve as direct file download (local file exists)
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;

                // Robust filename extraction from Content-Disposition header
                let filename = `browser-${platform}`;
                if (contentDisposition) {
                    const filenameMatch = contentDisposition.match(/filename\*?=([^;]+)/i);
                    if (filenameMatch) {
                        let extracted = filenameMatch[1].trim();
                        extracted = extracted.replace(/^["']|["']$/g, '');
                        if (extracted.includes("''")) {
                            extracted = decodeURIComponent(extracted.split("''")[1]);
                        }
                        filename = extracted;
                    }
                }

                const extensionMap = { win: '.exe', mac: '.dmg', linux: '.AppImage' };
                if (!filename.includes('.')) {
                    filename += extensionMap[platform] || '';
                }

                a.download = filename;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
            } else {
                // Response is JSON - redirect to download URL
                const data = await response.json();
                if (data.download_url) {
                    window.location.href = data.download_url;
                } else {
                    throw new Error('Download failed - no valid download URL');
                }
            }
        } else {
            throw new Error('Download failed');
        }
    } catch (err) {
        console.error('Download error:', err);
        // Fallback: redirect to download page
        window.location.href = '/download';
    } finally {
        btn.classList.remove('loading');
    }
}


// ========================================
// SERVERLESS STATS POLLING
// ========================================
const STATS_REFRESH_INTERVAL = 15000;

async function refreshStats() {
    try {
        const response = await fetch('/api/stats', { cache: 'no-store' });
        if (!response.ok) {
            throw new Error(`Stats request failed with status ${response.status}`);
        }
        updateStatsDisplay(await response.json());
        updateConnectionStatus(true);
    } catch (error) {
        console.error('Failed to refresh stats:', error);
        updateConnectionStatus(false, true);
    } finally {
        window.setTimeout(refreshStats, STATS_REFRESH_INTERVAL);
    }
}

function initStatsPolling() {
    void refreshStats();
}

function updateConnectionStatus(connected, failed = false) {
    const indicator = document.querySelector('.connection-indicator');
    if (indicator) {
        indicator.classList.toggle('connected', connected);
        indicator.classList.toggle('disconnected', !connected);
        indicator.classList.toggle('failed', failed);
    }
}

function updateStatsDisplay(stats) {
    const formatted = formatStatsWasm(stats);
    const targetIds = {
        total_downloads: ['stat-downloads', 'stat-downloads-hero'],
        total_visitors: ['stat-visitors', 'stat-visitors-hero'],
        active_users: ['stat-active-hero']
    };

    for (const [key, ids] of Object.entries(targetIds)) {
        const value = formatted[key];
        if (value === undefined) continue;

        for (const id of ids) {
            const element = document.getElementById(id);
            if (element) element.textContent = value;
        }
    }
}


// ========================================
// INTERSECTION OBSERVER FOR ANIMATIONS
// ========================================
function initAnimations() {
    const observerOptions = { threshold: 0.1, rootMargin: '0px 0px -50px 0px' };
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('animate-in');
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    document.querySelectorAll('.animate-in').forEach(el => observer.observe(el));
}


// ========================================
// INITIALIZATION
// ========================================
async function init() {
    // Fetch CSRF token before tracking visits and downloads.
    await fetchCsrfToken();
    await trackVisit();

    // Detect and load user's preferred language (auto-detection from browser settings)
    const preferredLang = detectPreferredLanguage();
    await loadLocale(preferredLang);

    // Initialize theme
    initTheme();

    // Register service worker
    registerServiceWorker();

    // Initialize components
    initMobileMenu();
    initSmoothScroll();
    initStatsPolling();
    initAnimations();

    // Add download handlers
    document.addEventListener('click', handleDownload);

    // Add language switcher handlers (single handler, no duplicates)
    document.addEventListener('click', async (e) => {
        const langBtn = e.target.closest('[data-lang]');
        if (langBtn) {
            const lang = langBtn.dataset.lang;
            if (lang !== currentLang) {
                await loadLocale(lang);
                // Track language change
                sendAnalytics('language_change', { language: lang });
            }
        }
    });

    console.log('App initialized');
}

// Start initialization when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// Export for testing
export { loadLocale, toggleTheme, sendAnalytics, trackDownload };