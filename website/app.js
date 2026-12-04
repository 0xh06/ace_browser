// ========================================
// I18N SYSTEM
// ========================================
const SUPPORTED_LANGUAGES = ['fr', 'en'];
const DEFAULT_LANGUAGE = 'fr';
let currentLang = DEFAULT_LANGUAGE;
let locales = {};

async function loadLocale(lang) {
    try {
        const response = await fetch(`/api/locales/${lang}`);
        if (!response.ok) throw new Error('Failed to load locale');
        locales = await response.json();
        currentLang = lang;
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

function getNestedTranslation(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj);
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
    const allowedLanguages = new Set(['fr', 'en']);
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
        // Sanitize the event data
        const eventData = sanitizeAnalyticsEvent({
            type: eventName,
            ...data,
        });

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

// Platform mapping from display names to server-acceptable values
function mapDisplayPlatformToCode(displayPlatform) {
    const platformMap = {
        'WIN x64': 'win',
        'MAC ARM64': 'mac',
        'LINUX AppImage': 'linux'
    };
    return platformMap[displayPlatform] || 'linux'; // default to linux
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
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;

            // Robust filename extraction from Content-Disposition header
            let filename = `browser-${platform}`;
            const contentDisposition = response.headers.get('Content-Disposition');
            if (contentDisposition) {
                // Handle both filename= and filename*= formats
                const filenameMatch = contentDisposition.match(/filename\*?=([^;]+)/i);
                if (filenameMatch) {
                    let extracted = filenameMatch[1].trim();
                    // Remove surrounding quotes
                    extracted = extracted.replace(/^["']|["']$/g, '');
                    // Handle RFC 5987 encoding (filename*=UTF-8''...)
                    if (extracted.includes("''")) {
                        extracted = decodeURIComponent(extracted.split("''")[1]);
                    }
                    filename = extracted;
                }
            }

            // Ensure correct extension based on platform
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
// REAL-TIME STATS (WEBSOCKET WITH AUTHENTICATION)
// ========================================
let socket = null;
let statsReconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;
let isAuthenticated = false;

function initWebSocket() {
    if (typeof io === 'undefined') {
        console.warn('Socket.io not loaded');
        return;
    }

    socket = io({
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: MAX_RECONNECT_ATTEMPTS,
        reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
        console.log('WebSocket connected');
        statsReconnectAttempts = 0;
        updateConnectionStatus(true);

        // Authenticate immediately with CSRF token
        const token = getCsrfToken();
        if (token) {
            socket.emit('authenticate', { csrfToken: token });
        } else {
            // Fetch token and retry
            fetchCsrfToken().then(() => {
                const newToken = getCsrfToken();
                if (newToken) {
                    socket.emit('authenticate', { csrfToken: newToken });
                }
            });
        }
    });

    socket.on('disconnect', (reason) => {
        console.log('WebSocket disconnected:', reason);
        updateConnectionStatus(false);
        isAuthenticated = false;

        // Reset reconnection attempts on intentional disconnect
        if (reason === 'io client disconnect') {
            statsReconnectAttempts = 0;
        }
    });

    socket.on('connect_error', (err) => {
        console.error('WebSocket connection error:', err);
        statsReconnectAttempts++;
        if (statsReconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
            updateConnectionStatus(false, true);
        }
    });

    socket.on('reconnect', (attemptNumber) => {
        console.log(`WebSocket reconnected after ${attemptNumber} attempts`);
        statsReconnectAttempts = 0;
        updateConnectionStatus(true);

        // Re-authenticate on reconnect
        const token = getCsrfToken();
        if (token) {
            socket.emit('authenticate', { csrfToken: token });
        }
    });

    socket.on('reconnect_failed', () => {
        console.error('WebSocket reconnection failed after max attempts');
        updateConnectionStatus(false, true);
    });

    socket.on('authenticated', (data) => {
        if (data.success) {
            isAuthenticated = true;
            console.log('WebSocket authenticated successfully');
        }
    });

    socket.on('auth_error', (data) => {
        console.error('WebSocket authentication failed:', data.error);
        isAuthenticated = false;
        // Try to get a new token and re-authenticate
        fetchCsrfToken().then(() => {
            const newToken = getCsrfToken();
            if (newToken && socket.connected) {
                socket.emit('authenticate', { csrfToken: newToken });
            }
        });
    });

    socket.on('stats', (data) => {
        updateStatsDisplay(data);
    });

    socket.on('download-count', (data) => {
        updateDownloadCount(data.count);
    });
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
    Object.entries(stats).forEach(([key, value]) => {
        // Use ID-based selectors to match HTML structure
        const element = document.getElementById(key);
        if (!element) {
            // Fallback to data-stat attribute for backward compatibility
            const fallback = document.querySelector(`[data-stat="${key}"]`);
            if (fallback) {
                fallback.textContent = formatNumber(value);
            }
        } else {
            element.textContent = formatNumber(value);
        }
    });
}

function updateDownloadCount(count) {
    // Use ID-based selector to match HTML structure
    const element = document.getElementById('stat-downloads');
    if (element) {
        element.textContent = formatNumber(count);
    }
}

function formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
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
    // Fetch CSRF token first (needed for download tracking and WebSocket auth)
    await fetchCsrfToken();

    // Load default locale
    await loadLocale(DEFAULT_LANGUAGE);

    // Initialize theme
    initTheme();

    // Register service worker
    registerServiceWorker();

    // Initialize components
    initMobileMenu();
    initSmoothScroll();
    initWebSocket();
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