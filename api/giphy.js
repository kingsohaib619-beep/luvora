export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const apiKey = process.env.GIPHY_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'GIPHY is not configured' });
  const q = String(req.query.q || '').trim().slice(0, 80);
  const endpoint = q
    ? 'https://api.giphy.com/v1/stickers/search'
    : 'https://api.giphy.com/v1/stickers/trending';
  const url = new URL(endpoint);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('limit', '30');
  url.searchParams.set('rating', 'pg-13');
  url.searchParams.set('lang', 'ar');
  url.searchParams.set('bundle', 'messaging_non_clips');
  if (q) url.searchParams.set('q', q);
  try {
    const response = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
    if (!response.ok) return res.status(502).json({ error: 'GIPHY request failed' });
    const payload = await response.json();
    const data = (payload.data || []).map(item => {
      const images = item.images || {};
      const original = images.fixed_width || images.original || images.downsized;
      const preview = images.fixed_width_small || images.fixed_width_still || original;
      return original && original.url ? {
        id: item.id,
        title: item.title || 'GIPHY sticker',
        url: original.url,
        preview: preview?.url || original.url
      } : null;
    }).filter(Boolean);
    return res.status(200).json({ data });
  } catch (_) {
    return res.status(502).json({ error: 'Unable to reach GIPHY' });
  }
}