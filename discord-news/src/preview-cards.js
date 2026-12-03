// n8n Code node "Build Preview Cards" (workflow "Discord News · Preview").
// Turns Claude's ranked picks into Components V2 cards (with the article image) for Skizzik's DM. No buttons.
const ctx = $('Collect AI-in-games').first().json;
const resp = $('Claude Rank').first().json;
const txt = (resp.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
const m = txt.match(/\{[\s\S]*\}/);
let picks = [];
try { picks = (JSON.parse(m[0]).picks) || []; } catch (e) { picks = []; }
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const helpers = this.helpers;
const MEDIA_ACCOUNTS = /^(ign|pcgamer|gamespot|kotaku|eurogamer|gamesradar|rockpapershotgun|rpsupdates|verge|theverge|gematsu|gamesindustrybiz|gamedeveloper|venturebeat|80lv|unrealengine|godotengine)$/i;
// Primary source: the first link in the article to an official site (not the outlet itself).
const OFFICIAL_HOSTS = /^(?:[a-z0-9-]+\.)*(unity\.com|unrealengine\.com|epicgames\.com|news\.xbox\.com|xbox\.com|blog\.playstation\.com|playstation\.com|nvidia\.com|store\.steampowered\.com|steamcommunity\.com|github\.com|huggingface\.co|ubisoft\.com|ea\.com|roblox\.com|microsoft\.com|godotengine\.org|krafton\.com|tencent\.com|netease\.com|square-enix\.com|bandainamco\.com|nintendo\.com)$/i;
const hostOf = (u) => { const mm = String(u || '').match(/^https?:\/\/([^\/?#:]+)/i); return mm ? mm[1].toLowerCase().replace(/^www\./, '') : ''; };
const primaryOf = (html, url) => {
  const own = hostOf(url);
  const body = html.slice(Math.max(0, html.search(/<article[\s>]/i)));
  for (const mm of body.matchAll(/<a[^>]+href=["'](https?:\/\/[^"'#]+)["']/gi)) {
    const h = hostOf(mm[1]);
    if (h && h !== own && OFFICIAL_HOSTS.test(h) && !/\/(login|signup|account|careers|privacy|terms)/i.test(mm[1])) return { url: mm[1], host: h };
  }
  return null;
};
const pages = {};
const image = async (url) => {
  try {
    const html = String(await helpers.httpRequest({ url, timeout: 15000, headers: { 'User-Agent': UA, 'Accept': 'text/html' } })).slice(0, 600000);
    pages[url] = html;
    const tw = html.match(/(?:twitter|x)\.com\/([A-Za-z0-9_]+)\/status\/(\d+)/);
    if (tw && !MEDIA_ACCOUNTS.test(tw[1])) {
      try {
        const j = await helpers.httpRequest({ url: 'https://api.fxtwitter.com/' + tw[1] + '/status/' + tw[2], json: true, timeout: 10000 });
        const ph = ((((j || {}).tweet || {}).media || {}).photos) || [];
        if (ph[0] && ph[0].width >= 1000) return ph[0].url;
      } catch (e) {}
    }
    const mm = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]*content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["']/i);
    if (!mm) return '';
    let u = mm[1].replace(/&amp;/g, '&').trim();
    if (u.startsWith('//')) u = 'https:' + u;
    return /^https:\/\//.test(u) ? u : '';
  } catch (e) { return ''; }
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const out = [];
// Image is required: walk the ranked picks, keep the first 5 that have an image.
const ready = [];
for (const p of picks) {
  if (ready.length >= 5) break;
  const c = ctx.candidates.find(x => x.id === p.pick);
  if (!c) continue;
  const img = await image(c.url);
  if (!img) continue;
  const prim = pages[c.url] ? primaryOf(pages[c.url], c.url) : null;
  ready.push({ p, c, img, prim });
}
const total = ready.length;
if (!total) {
  out.push({ json: { body: { flags: 4096, content: 'Preview: nothing about AI in games in the last 3 days passed the filter with an image (' + ctx.candidates.length + ' items checked, ' + picks.length + ' picked).', allowed_mentions: { parse: [] } } } });
}
for (let i = 0; i < total; i++) {
  const { p, c, img, prim } = ready[i];
  const post = String(p.post || '').replace(/\r/g, '').trim();
  const lines = post.split('\n');
  const last = lines[lines.length - 1] || '';
  const hasSource = /^-# Source:/.test(last);
  const d = new Date(c.date);
  const date = isNaN(d.getTime()) ? '' : d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
  const inner = [{ type: 10, content: '-# ' + ['AI in games', c.site, date].filter(Boolean).join(' · ') }];
  if (img) inner.push({ type: 12, items: [{ media: { url: img } }] });
  inner.push({ type: 10, content: (hasSource ? lines.slice(0, -1).join('\n') : post).trim().slice(0, 3500) });
  inner.push({ type: 14, divider: true, spacing: 1 });
  if (hasSource) inner.push({ type: 10, content: last + (prim ? ' · Original: [' + prim.host + '](<' + prim.url + '>)' : '') });
  inner.push({ type: 1, components: [{ type: 2, style: 5, label: ('Read on ' + c.site).slice(0, 80), url: c.url }] });
  out.push({ json: { body: {
    flags: 32768 | 4096,
    allowed_mentions: { parse: [] },
    components: [
      { type: 10, content: '-# Preview ' + (i + 1) + '/' + total + ' · found via ' + c.feed + '\n-# Why: ' + String(p.relevance || '').slice(0, 250) },
      { type: 17, accent_color: 0x5865F2, components: inner },
    ],
  } } });
}
return out;
