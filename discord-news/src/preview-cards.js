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
const image = async (url) => {
  try {
    const html = String(await helpers.httpRequest({ url, timeout: 15000, headers: { 'User-Agent': UA, 'Accept': 'text/html' } })).slice(0, 600000);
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
const total = picks.length;
if (!total) {
  out.push({ json: { body: { flags: 4096, content: 'Preview: nothing about AI in games in the last 3 days passed the filter (' + ctx.candidates.length + ' items checked).', allowed_mentions: { parse: [] } } } });
}
for (let i = 0; i < total; i++) {
  const p = picks[i];
  const c = ctx.candidates.find(x => x.id === p.pick);
  if (!c) continue;
  const post = String(p.post || '').replace(/\r/g, '').trim();
  const lines = post.split('\n');
  const last = lines[lines.length - 1] || '';
  const hasSource = /^-# Source:/.test(last);
  const d = new Date(c.date);
  const date = isNaN(d.getTime()) ? '' : d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
  const img = await image(c.url);
  const inner = [{ type: 10, content: '-# ' + ['AI in games', c.site, date].filter(Boolean).join(' · ') }];
  if (img) inner.push({ type: 12, items: [{ media: { url: img } }] });
  inner.push({ type: 10, content: (hasSource ? lines.slice(0, -1).join('\n') : post).trim().slice(0, 3500) });
  inner.push({ type: 14, divider: true, spacing: 1 });
  if (hasSource) inner.push({ type: 10, content: last });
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
