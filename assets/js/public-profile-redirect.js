/* Keep public profile links compatible while redirecting through the canonical profile page. */
const params = new URLSearchParams(location.search);
location.replace('profile.html' + (params.toString() ? '?' + params.toString() : ''));
