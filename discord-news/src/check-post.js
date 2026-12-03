// n8n Code node "Check Post" (workflow "Discord News · Drafts").
// Reads Claude's answer, checks the post against David's format rules, pulls the article image
// and builds two Discord messages (Components V2): the final card and the draft (with Publish / More news / Delete) for #industry-news-test.
const ctx = $('Collect Candidates').first().json;
const resp = $input.first().json;
const txt = (resp.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
const m = txt.match(/\{[\s\S]*\}/);
if (!m) throw new Error('Claude answer has no JSON: ' + txt.slice(0, 300));
let parsed;
try { parsed = JSON.parse(m[0]); } catch (e) { throw new Error('Claude JSON parse failed: ' + m[0].slice(0, 300)); }
const picks = Array.isArray(parsed.picks) ? parsed.picks : [];
const weekly = false;

// ---- image + primary source helpers ----
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const helpers = this.helpers;
const MEDIA_ACCOUNTS = /^(ign|pcgamer|gamespot|kotaku|eurogamer|gamesradar|rockpapershotgun|rpsupdates|verge|theverge|gematsu|gamesindustrybiz|gamedeveloper|venturebeat|80lv|unrealengine|godotengine)$/i;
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
const pageImage = async (url) => {
  try {
    const html = String(await helpers.httpRequest({ url, timeout: 15000, headers: { 'User-Agent': UA, 'Accept': 'text/html' } })).slice(0, 600000);
    let img = '';
    // 1) a photo from a post on X embedded in the article (often the official key art, full size)
    const tw = html.match(/(?:twitter|x)\.com\/([A-Za-z0-9_]+)\/status\/(\d+)/);
    if (tw && !MEDIA_ACCOUNTS.test(tw[1])) {
      try {
        const j = await helpers.httpRequest({ url: 'https://api.fxtwitter.com/' + tw[1] + '/status/' + tw[2], json: true, timeout: 10000 });
        const ph = ((((j || {}).tweet || {}).media || {}).photos) || [];
        if (ph[0] && ph[0].width >= 1000 && /^https:\/\//.test(ph[0].url)) img = ph[0].url;
      } catch (e) {}
    }
    // 2) otherwise og:image / twitter:image
    if (!img) {
      const mm = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]*content=["']([^"']+)["']/i)
        || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["']/i);
      if (mm) {
        let u = mm[1].replace(/&amp;/g, '&').trim();
        if (u.startsWith('//')) u = 'https:' + u;
        if (u.startsWith('/')) { const h = url.match(/^https?:\/\/[^\/]+/); u = h ? h[0] + u : ''; }
        if (/^https:\/\//.test(u)) img = u;
      }
    }
    return { img, prim: primaryOf(html, url) };
  } catch (e) { return { img: '', prim: null }; }
};

// ---- the first ranked pick that has an image becomes the draft (image is required) ----
let out = null, cand = null, image_url = '', prim = null;
for (const p of picks) {
  const c = ctx.candidates.find(x => x.id === p.pick);
  if (!c || !p.post) continue;
  const r = await pageImage(c.url);
  if (!r.img) continue;
  out = p; cand = c; image_url = r.img; prim = r.prim;
  break;
}
if (!out) {
  // Nothing worth posting. Asked for (More news, /news, by hand): say so. On schedule: stay quiet.
  let asked = false;
  try { asked = $('On Demand').isExecuted === true; } catch (e) {}
  try { asked = asked || $('Run By Hand').isExecuted === true; } catch (e) {}
  return asked ? [{ json: { none: true, reason: picks.length ? 'no picked news had an image' : 'nothing about AI in games passed the filter' } }] : [];
}
out.reason = out.relevance || out.reason || '';
out.category = 'AI in games';

const post = String(out.post).replace(/\r/g, '').trim();
const tpl = String(out.template || (weekly ? '6' : ''));
const refs = [];

// ---- format check ----
const problems = [];
const lines = post.split('\n');
if (!/^\*\*[^*]+\*\*$/.test(lines[0] || '')) problems.push('first line must be the bold headline only');
lines.slice(1).forEach((l, i) => {
  const boldCount = (l.match(/\*\*/g) || []).length / 2;
  if (boldCount === 0) return;
  const lead = /^(- |\d+\. )\*\*[^*]+\*\*/.test(l) && boldCount === 1;
  if (!lead) problems.push('bold outside headline/lead-in on line ' + (i + 2));
});
const noBold = post.replace(/\*\*[^*]+\*\*/g, '');
if (/(^|[\s(])\*[^*\s][^*]*\*(?=[\s.,!?)]|$)/m.test(noBold) || /(^|\s)_[^_\s][^_]*_(?=[\s.,!?]|$)/m.test(noBold)) problems.push('italics');
if (lines.some(l => /^#{1,6}\s/.test(l))) problems.push('heading (#)');
if (/\p{Extended_Pictographic}/u.test(post)) problems.push('emoji');
const links = [...post.matchAll(/\[([^\]]+)\]\(([^)]*)\)/g)];
links.forEach(l => { if (!/^<https?:\/\/[^>]+>$/.test(l[2])) problems.push('link not in [Text](<url>) form: ' + l[1]); });
const bare = post.replace(/\[[^\]]+\]\(<[^>]+>\)/g, '');
if (/https?:\/\//.test(bare)) problems.push('bare url');
const last = lines[lines.length - 1] || '';
if (!weekly) {
  if (!/^-# Source: \[[^\]]+\]\(<https?:\/\/[^>]+>\)$/.test(last)) problems.push('last line must be -# Source: [Site](<url>)');
  const q = lines.filter(l => l.trim()).slice(-2, -1)[0] || '';
  if (!/\?\s*$/.test(q)) problems.push('no short question before the Source line');
  if (cand && !post.includes(cand.url)) problems.push('source url differs from the candidate url');
} else if (!/\?\s*$/.test(last)) problems.push('roundup must end with a question');
if (lines.filter(l => /^>/.test(l)).length > 2) problems.push('quote longer than two lines');
if (/\b[A-Z]{2,}(?:\s+[A-Z]{2,}){2,}\b/.test(post)) problems.push('ALL CAPS phrase');
if (/\btryll\b/i.test(post)) problems.push('mentions Tryll');
if (post.length > 1900) problems.push('too long (' + post.length + ' chars)');

// ---- Discord Components V2 card ----
// One container: small category label, big article image, the post (David's format), divider,
// source line and a link button. Accent colour by category.
const ACCENT = { 'AI in games': 0x5865F2, 'Gaming': 0x57F287, 'Dev tools': 0x00A8FC, 'AI': 0x9B59B6, 'Industry': 0xF0B232, 'Weekly roundup': 0xEB459E };
const category = String(out.category || (weekly ? 'Weekly roundup' : '')).split('|')[0].trim() || 'News';
const site = cand ? cand.site : '';
const bodyText = weekly ? post : lines.slice(0, -1).join('\n').trim();
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const d = cand ? new Date(cand.date) : new Date();
const dateLabel = isNaN(d.getTime()) ? '' : d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
const inner = [{ type: 10, content: '-# ' + [category, site, dateLabel].filter(Boolean).join(' · ') }];
if (image_url) inner.push({ type: 12, items: [{ media: { url: image_url }, description: (lines[0] || '').replace(/\*/g, '').slice(0, 250) }] });
inner.push({ type: 10, content: bodyText.slice(0, 3500) });
if (!weekly) {
  inner.push({ type: 14, divider: true, spacing: 1 });
  inner.push({ type: 10, content: last + (prim ? ' · Original: [' + prim.host + '](<' + prim.url + '>)' : '') });
  if (cand) inner.push({ type: 1, components: [{ type: 2, style: 5, label: ('Read on ' + site).slice(0, 80), url: cand.url }] });
}
const card = { type: 17, accent_color: ACCENT[category] || 0x5865F2, components: inner };
const final_payload = { flags: 32768, allowed_mentions: { parse: [] }, components: [card] };

const draft_id = 'd' + Date.now().toString(36);
const kindLabel = weekly ? 'weekly roundup' : (cand ? cand.feed + ' · ' + cand.site : 'post');
const meta = [
  '-# Draft · ' + kindLabel + ' · template ' + tpl + ' · ' + category + (image_url ? '' : ' · no image found'),
  '-# Why: ' + String(out.reason || '-').slice(0, 300),
  problems.length ? '-# Format check: ' + problems.join('; ') : '-# Format check: OK',
].join('\n');
const draft_payload = {
  flags: 32768 | 4096, // Components V2 + silent (no push / desktop notification)
  allowed_mentions: { parse: [] },
  components: [
    { type: 10, content: meta },
    card,
    { type: 1, components: [
      { type: 2, style: 3, label: 'Publish', custom_id: 'dn:pub:' + draft_id },
      { type: 2, style: 1, label: 'More news', custom_id: 'dn:more:' + draft_id },
      { type: 2, style: 4, label: 'Delete', custom_id: 'dn:del:' + draft_id },
    ] },
  ],
};

return [{ json: {
  draft_id,
  kind: ctx.mode,
  template: tpl,
  source_ref: cand ? (cand.ref || 'url:' + cand.url) : '',
  url: cand ? cand.url : '',
  text: post,
  category,
  image_url,
  problems,
  draft_payload,
  final_payload,
} }];
