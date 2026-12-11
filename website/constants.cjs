/**
 * Shared international constants for the browser website (CommonJS version)
 * Used by server.js
 */

// Supported languages for the website
const SUPPORTED_LANGUAGES = ['fr', 'en', 'es'];
const DEFAULT_LANGUAGE = 'fr';

// Countries where Spanish should be auto-detected (ISO 3166-1 alpha-2 codes)
const SPANISH_SPEAKING_COUNTRIES = [
    'CL', 'ES', 'MX', 'AR', 'CO', 'PE', 'VE', 'EC', 'UY', 'PY', 'BO'
];

// Allowed values for analytics event validation (must match server.js)
const ALLOWED_EVENT_TYPES = new Set([
    'page_view',
    'download_click',
    'language_change',
    'theme_toggle'
]);

const ALLOWED_DOWNLOAD_PLATFORMS = new Set(['win', 'mac', 'linux']);
const ALLOWED_LANGUAGES = new Set(['fr', 'en', 'es']);
const ALLOWED_THEMES = new Set(['light', 'dark']);

module.exports = {
    SUPPORTED_LANGUAGES,
    DEFAULT_LANGUAGE,
    SPANISH_SPEAKING_COUNTRIES,
    ALLOWED_EVENT_TYPES,
    ALLOWED_DOWNLOAD_PLATFORMS,
    ALLOWED_LANGUAGES,
    ALLOWED_THEMES
};