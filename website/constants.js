/**
 * Shared international constants for the browser website (ES Module version)
 * Used by app.js and wasm-loader.js
 */

// Supported languages for the website
export const SUPPORTED_LANGUAGES = ['fr', 'en', 'es'];
export const DEFAULT_LANGUAGE = 'fr';

// Countries where Spanish should be auto-detected (ISO 3166-1 alpha-2 codes)
export const SPANISH_SPEAKING_COUNTRIES = [
    'CL', 'ES', 'MX', 'AR', 'CO', 'PE', 'VE', 'EC', 'UY', 'PY', 'BO'
];

// Allowed values for analytics event validation (must match server.js)
export const ALLOWED_EVENT_TYPES = new Set([
    'page_view',
    'download_click',
    'language_change',
    'theme_toggle'
]);

export const ALLOWED_DOWNLOAD_PLATFORMS = new Set(['win', 'mac', 'linux']);
export const ALLOWED_LANGUAGES = new Set(['fr', 'en', 'es']);
export const ALLOWED_THEMES = new Set(['light', 'dark']);