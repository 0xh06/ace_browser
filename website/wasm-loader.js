/**
 * WASM Module Loader for Browser Website
 *
 * This module loads the Rust/WASM compiled module and provides
 * JavaScript wrappers for the performance-critical functions.
 *
 * Usage:
 *   import { initWasm, formatNumber, sanitizeAnalyticsEvent, getNestedTranslation } from './wasm-loader.js';
 *   await initWasm();
 *   const formatted = formatNumber(1500); // "1.5K"
 */

// Import shared constants to avoid creating Sets on every call
import {
    ALLOWED_EVENT_TYPES,
    ALLOWED_DOWNLOAD_PLATFORMS as ALLOWED_PLATFORMS,
    ALLOWED_LANGUAGES,
    ALLOWED_THEMES
} from './constants.js';

let wasmModule = null;
let wasmReady = false;

/**
 * Initialize the WASM module
 * @returns {Promise<Object>} The loaded WASM module exports
 */
export async function initWasm() {
    if (wasmReady && wasmModule) {
        return wasmModule;
    }

    try {
        // Load the WASM module - path will be /pkg/browser_wasm.js after wasm-pack build
        const module = await import('/pkg/browser_wasm.js');
        await module.default();
        wasmModule = module;
        wasmReady = true;
        console.log('[WASM] Module loaded successfully');
        return module;
    } catch (error) {
        console.warn('[WASM] Failed to load WASM module, falling back to JS:', error);
        wasmReady = false;
        return null;
    }
}

/**
 * Check if WASM is available and ready
 * @returns {boolean}
 */
export function isWasmReady() {
    return wasmReady && wasmModule !== null;
}

/**
 * Format a number for display (WASM optimized)
 * Falls back to JS implementation if WASM not available
 * @param {number} num - Number to format
 * @returns {string} Formatted string (e.g., "1.5K", "2.3M")
 */
export function formatNumber(num) {
    if (wasmReady && wasmModule && typeof wasmModule.format_number === 'function') {
        return wasmModule.format_number(num);
    }
    // JS fallback
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
}

/**
 * Format multiple numbers at once (batch operation, more efficient)
 * @param {number[]} numbers - Array of numbers to format
 * @returns {string[]} Array of formatted strings
 */
export function formatNumbersBatch(numbers) {
    if (wasmReady && wasmModule && typeof wasmModule.format_numbers_batch === 'function') {
        return wasmModule.format_numbers_batch(numbers);
    }
    // JS fallback
    return numbers.map(formatNumber);
}

/**
 * Sanitize analytics event (WASM optimized)
 * Matches server-side validation exactly
 * @param {Object} event - Event object with type, platform, language, theme, url, referrer
 * @param {string} sessionId - Current session ID
 * @param {string} currentPathname - Current page pathname
 * @param {string} currentReferrer - Current page referrer
 * @returns {Object|null} Sanitized event or null if invalid
 */
export function sanitizeAnalyticsEvent(event, sessionId, currentPathname, currentReferrer) {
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
    // JS fallback (from app.js)
    return sanitizeAnalyticsEventJs(event, sessionId, currentPathname, currentReferrer);
}

/**
 * Batch sanitize multiple analytics events
 * @param {Object[]} events - Array of event objects
 * @param {string} sessionId - Current session ID
 * @param {string} currentPathname - Current page pathname
 * @param {string} currentReferrer - Current page referrer
 * @returns {Object[]} Array of sanitized events
 */
export function sanitizeAnalyticsEventsBatch(events, sessionId, currentPathname, currentReferrer) {
    if (wasmReady && wasmModule && typeof wasmModule.sanitize_analytics_events_batch === 'function') {
        try {
            const eventsJson = JSON.stringify(events);
            const resultJson = wasmModule.sanitize_analytics_events_batch(
                eventsJson,
                sessionId,
                currentPathname,
                currentReferrer
            );
            return JSON.parse(resultJson);
        } catch (error) {
            console.warn('[WASM] sanitize_analytics_events_batch failed, falling back to JS:', error);
        }
    }
    // JS fallback
    return events
        .map(e => sanitizeAnalyticsEventJs(e, sessionId, currentPathname, currentReferrer))
        .filter(Boolean);
}

/**
 * Get nested translation value (WASM optimized)
 * @param {Object} locales - Locales object
 * @param {string} path - Dot-notation path (e.g., "hero.title")
 * @returns {string} Translation or path as fallback
 */
export function getNestedTranslation(locales, path) {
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
 * Batch translation lookup for multiple keys
 * @param {Object} locales - Locales object
 * @param {string[]} paths - Array of dot-notation paths
 * @returns {Object} Map of path -> translation
 */
export function getNestedTranslationsBatch(locales, paths) {
    if (wasmReady && wasmModule && typeof wasmModule.get_nested_translations_batch === 'function') {
        try {
            const localesJson = JSON.stringify(locales);
            const pathsJson = JSON.stringify(paths);
            const resultJson = wasmModule.get_nested_translations_batch(localesJson, pathsJson);
            return JSON.parse(resultJson);
        } catch (error) {
            console.warn('[WASM] get_nested_translations_batch failed, falling back to JS:', error);
        }
    }
    // JS fallback
    const results = {};
    for (const path of paths) {
        results[path] = getNestedTranslation(locales, path);
    }
    return results;
}

/**
 * Format stats for display (WASM optimized)
 * @param {Object} stats - Raw stats object { total_downloads, total_visitors, active_users }
 * @returns {Object} Formatted stats { total_downloads, total_visitors, active_users }
 */
export function formatStats(stats) {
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
        total_downloads: formatNumber(stats.total_downloads || 0),
        total_visitors: formatNumber(stats.total_visitors || 0),
        active_users: formatNumber(stats.active_users || 0),
    };
}

/**
 * Map display platform to server code (WASM optimized)
 * @param {string} displayPlatform - Display platform string (e.g., "WIN x64")
 * @returns {string} Server code (e.g., "win")
 */
export function mapDisplayPlatformToCode(displayPlatform) {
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

/**
 * Batch escape HTML for multiple strings (WASM optimized)
 * @param {string[]} strings - Array of strings to escape
 * @returns {string[]} Array of HTML-escaped strings
 */
export function escapeHtmlBatch(strings) {
    if (wasmReady && wasmModule && typeof wasmModule.escape_html_batch === 'function') {
        return wasmModule.escape_html_batch(strings);
    }
    // JS fallback
    const escapeMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };
    return strings.map(s => s.replace(/[&<>"']/g, match => escapeMap[match]));
}

/**
 * Validate a stats object against the expected schema
 * @param {Object} stats - Stats object to validate
 * @returns {boolean} True if valid
 */
export function validateStats(stats) {
    if (wasmReady && wasmModule && typeof wasmModule.validate_stats === 'function') {
        try {
            return wasmModule.validate_stats(JSON.stringify(stats));
        } catch (error) {
            console.warn('[WASM] validate_stats failed, falling back to JS:', error);
        }
    }
    // JS fallback
    if (!stats || typeof stats !== 'object') return false;
    const validKeys = ['total_downloads', 'total_visitors', 'active_users'];
    for (const key of Object.keys(stats)) {
        if (!validKeys.includes(key)) return false;
        if (typeof stats[key] !== 'number' && typeof stats[key] !== 'string') return false;
    }
    return true;
}

/**
 * JS Fallback for sanitizeAnalyticsEvent (from app.js)
 * @private
 */
function sanitizeAnalyticsEventJs(event, sessionId, currentPathname, currentReferrer) {
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
        return null;
    }

    // Use imported Sets (pre-defined, no allocation on each call)
    const allowedTypes = ALLOWED_EVENT_TYPES;
    const allowedPlatforms = ALLOWED_PLATFORMS;
    const allowedLanguages = ALLOWED_LANGUAGES;
    const allowedThemes = ALLOWED_THEMES;

    const sanitized = {
        type: event.type,
        sessionId: sessionId,
        timestamp: event.timestamp || Date.now(),
        url: currentPathname,
        referrer: currentReferrer || null,
    };

    if (!allowedTypes.has(sanitized.type)) {
        return null;
    }

    if (event.platform && typeof event.platform === 'string' && allowedPlatforms.has(event.platform)) {
        sanitized.platform = event.platform;
    }
    if (event.language && typeof event.language === 'string' && allowedLanguages.has(event.language)) {
        sanitized.language = event.language;
    }
    if (event.theme && typeof event.theme === 'string' && allowedThemes.has(event.theme)) {
        sanitized.theme = event.theme;
    }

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

// Export all functions as a namespace for convenience
export const wasm = {
    init: initWasm,
    isReady: isWasmReady,
    formatNumber,
    formatNumbersBatch,
    sanitizeAnalyticsEvent,
    sanitizeAnalyticsEventsBatch,
    getNestedTranslation,
    getNestedTranslationsBatch,
    formatStats,
    mapDisplayPlatformToCode,
    escapeHtmlBatch,
    validateStats,
};

export default wasm;