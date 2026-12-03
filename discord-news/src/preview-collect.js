// n8n Code node "Collect AI-in-games" (workflow "Discord News · Preview"). Sends NOTHING anywhere.
// Strict "AI in games" search: Telegram bot stories + Discord feeds + Bing News queries (en-US, last 3 days).
// Claude ranks up to 5 picks and writes the posts; the result is read from the execution, not posted.
const H = 3600e3;
const now = Date.now();
const windowH = 72;
const norm = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('#')[0].split('?')[0].replace(/\/+$/, '');
const host = (u) => { const m = String(u || '').match(/^https?:\/\/(?:www\.)?([^\/?#]+)/i); return m ? m[1] : ''; };

const stories = $('Load Stories').all().map(i => i.json).filter(s => s && s.story_id);
const posts = $('Load Posts').all().map(i => i.json).filter(p => p && p.draft_id);
const sources = $('Load Sources').all().map(i => i.json).filter(s => s && s.active === true && s.feed_url);
const usedUrls = new Set(posts.map(p => norm(p.url)).filter(Boolean));
const seen = new Set();

const cands = [];
const add = (c) => { const k = norm(c.url); if (!k || seen.has(k) || usedUrls.has(k)) return; seen.add(k); c.id = 'C' + (cands.length + 1); cands.push(c); };

for (const s of stories) {
  const t = Date.parse(s.first_sent);
  if (isNaN(t) || now - t > windowH * H || /news\.google\.com/i.test(s.url || '')) continue;
  add({ feed: 'tg-bot:' + s.bucket, title: s.headline, about: s.summary, url: s.url, site: host(s.url), date: s.first_sent });
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const dec = (s) => (s || '').replace(/<!\[CDATA\[([^]*?)\]\]>/g, '$1').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10))).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const strip = (s) => dec(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const pick = (b, tags) => { for (const t of tags) { const m = b.match(new RegExp('<' + t + '[^>]*>([^]*?)<\\/' + t + '>', 'i')); if (m) return m[1]; } return ''; };

const BING = [
  '"AI NPC"', '"AI NPCs"', '"generative AI" "video game"', '"generative AI" game developers', '"AI companion" game',
  '"AI-powered" game', '"AI voice" game characters', '"Unity AI"', '"Unreal Engine" AI', '"on-device AI" games',
  '"AI mod" game', 'Steam "AI disclosure"', 'LLM NPC dialogue game', '"AI" game studio "machine learning"',
];
const feeds = sources.map(s => ({ name: s.name, url: s.feed_url, kind: s.kind }))
  .concat(BING.map(q => ({ name: 'bing', url: 'https://www.bing.com/news/search?q=' + encodeURIComponent(q) + '&format=rss&setlang=en-us&cc=US&mkt=en-US&qft=interval%3d%227%22', kind: 'bing:' + q })));
const stats = [];
for (const f of feeds) {
  let body = '';
  try { body = String(await this.helpers.httpRequest({ url: f.url, timeout: 20000, headers: { 'User-Agent': UA, 'Accept': 'application/rss+xml, application/xml, text/xml, */*' } })); }
  catch (e) { stats.push(f.kind + ': failed'); continue; }
  const isAtom = /<entry[\s>]/.test(body) && !/<item[\s>]/.test(body);
  const blocks = (body.match(isAtom ? /<entry[\s>][^]*?<\/entry>/gi : /<item[\s>][^]*?<\/item>/gi) || []).slice(0, 15);
  let n = 0;
  for (const b of blocks) {
    if (n >= 10) break;
    const title = strip(pick(b, ['title']));
    let link = strip(pick(b, ['link']));
    if (!link) { const lm = b.match(/<link[^>]*href=["']([^"']+)["']/i); if (lm) link = lm[1]; }
    const um = link.match(/[?&]url=([^&]+)/); // Bing wraps the real link: ...apiclick.aspx?...&url=<encoded>
    if (um) { try { link = decodeURIComponent(um[1]); } catch (e) {} }
    const t = Date.parse(strip(pick(b, ['pubDate', 'published', 'updated', 'dc:date'])));
    if (!title || !/^https?:\/\//.test(link) || isNaN(t) || now - t > windowH * H) continue;
    let about = strip(pick(b, ['description', 'summary'])); if (about.length > 200) about = about.slice(0, 200);
    const site = f.name === 'bing' ? host(link) : f.name;
    add({ feed: f.kind, title, about, url: link.split('#')[0], site, date: new Date(t).toISOString() });
    n++;
  }
  stats.push(f.kind + ': ' + n);
}

const list = cands.slice(0, 220);
const RULES = `You pick news for the Discord server of Tryll Engine (on-device AI for games). The channel is ONLY about AI in games.

KEEP only news where AI and games meet, directly:
- A game, mod or studio using AI inside the game: AI NPCs, LLM dialogue, AI voices, AI companions, generative content, AI opponents, agents that play games.
- AI tools for making games: engine AI features (Unity, Unreal, Godot plugins), AI for game art, 3D, animation, voice, code, testing.
- On-device / local AI running in games or on gaming hardware.
- Facts about AI in the games industry: platform rules (Steam AI disclosure), adoption numbers, studio policies, research with a playable demo.
REJECT: gaming news with no AI angle; general AI news with no game angle; engine news without AI; opinion pieces, listicles,
funding, layoffs, lawsuits; promotion of competing AI-NPC middleware (Inworld, Convai, Artificial Agency, NVIDIA ACE pitches).
Prefer fresh, concrete news from known outlets. Two items about the same story count once.

Write each post in the community manager's format:
- Bold only the headline and the lead-in word of a bullet. "-" bullets, one line each. Empty line between blocks.
- Links masked: [Text](<url>). Last line: -# Source: [Site](<url>). One short question right before it.
- No headings, emojis, italics or ALL CAPS. Plain friendly English, under 900 characters. Only facts from the title and description.
Templates: 1 AI news short (headline, 1-2 sentences, "For games: ...", question, source); 2 AI news key points (What / Who / Runs on / For games);
3 game news short (announcement + one line on the AI use); 5 other (what happened + "Why it matters: ...").

Answer with JSON only: {"picks":[{"pick":"C<n>","template":"1|2|3|5","relevance":"one line: where exactly AI meets games","post":"<the post>"}]}
Up to 5 picks, best first. Fewer is fine; an empty list if nothing qualifies.`;

return [{ json: {
  candidates: list,
  feed_stats: stats,
  request_body: { model: 'claude-sonnet-5-5', max_tokens: 5000, system: RULES, messages: [{ role: 'user', content: JSON.stringify({ candidates: list }) }] },
} }];
