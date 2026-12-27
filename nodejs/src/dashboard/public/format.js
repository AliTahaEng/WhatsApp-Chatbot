/** Helpers of the dashboard page. Messages come from strangers: escape whatever goes into HTML. */

function escapeHtml(text) {
    const codes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(text ?? '').replace(/[&<>"']/g, character => codes[character]);
}

function truncateText(text, maxLength) {
    if (!text) return '';
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
}

/** The database writes UTC without saying so: "2026-01-31 14:05:00". */
function formatTime(timestamp) {
    const utc = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(timestamp);
    return new Date(utc ? `${timestamp.replace(' ', 'T')}Z` : timestamp).toLocaleString();
}

if (typeof module !== 'undefined') {
    module.exports = { escapeHtml, truncateText, formatTime };
}
