// n8n Code node "Collect Candidates" (workflow "Discord News · Drafts").
// Strict "AI in games" search: Telegram bot stories + official feeds + Discord feeds + Bing News queries (en-US, last 3 days).
// Claude ranks up to 3 picks; Check Post uses the first one that has an image. No good news -> no draft.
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
// Official / primary sources
const OFFICIAL = [
  { name: 'Unity Blog', url: 'https://unity.com/blog/rss', kind: 'official' },
  { name: 'Xbox Wire', url: 'https://news.xbox.com/en-us/feed/', kind: 'official' },
  { name: 'PlayStation Blog', url: 'https://blog.playstation.com/feed/', kind: 'official' },
  { name: 'NVIDIA Developer', url: 'https://developer.nvidia.com/blog/feed', kind: 'official' },
];
// Never: crypto / blockchain / web3 outlets and content farms
const BLOCKED = /(blockchain|crypto|coin|bitcoin|web3|nft|decrypt\.co|benzinga|msn\.com|yahoo\.com)/i;
const feeds = OFFICIAL.concat(sources.map(s => ({ name: s.name, url: s.feed_url, kind: s.kind })))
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
    if (BLOCKED.test(host(link)) || /\b(crypto|blockchain|web3|nft|token)\b/i.test(title)) continue;
    add({ feed: f.kind, title, about, url: link.split('#')[0], site, date: new Date(t).toISOString() });
    n++;
  }
  stats.push(f.kind + ': ' + n);
}

const list = cands.slice(0, 220);
const recent = posts
  .filter(p => now - Date.parse(p.created_at || 0) < 14 * 24 * H)
  .sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))
  .map(p => String(p.text || '').split('\n')[0]);
const RULES = `You pick news for the Discord server of Tryll Engine, an AI-native company that makes on-device AI for games.
The channel is ONLY about AI in games, and we post rarely: only the most interesting, clearly relevant news.

KEEP only news where AI is the main point AND it is about games:
- A game, mod or studio shipping AI inside the game: AI NPCs, LLM dialogue, AI voices, AI companions, generative content, AI opponents, agents that play games.
- AI tools for making games: engine AI features (Unity, Unreal, Godot), AI for game art, 3D, animation, voice, code, testing.
- On-device / local AI running in games or on gaming hardware (NVIDIA, consumer GPUs, consoles, phones).
- Concrete progress of AI in the games industry: big studios or platforms adopting AI, launches, demos people can try.
REJECT:
- News where AI is only a side angle (a store event cancelled, layoffs "because of AI", a game review mentioning AI).
- News that shows AI in games as a problem: bans, restrictions, backlash, "AI slop", lawsuits, legal fears. We are an AI-native company; posts must not argue against AI in games.
- Anything about crypto, blockchain, web3, NFT, tokens.
- General AI news with no game angle; gaming news with no AI angle; opinion pieces, listicles, funding, competing AI-NPC middleware (Inworld, Convai, Artificial Agency, NVIDIA ACE pitches).
SOURCES: prefer the primary source (the company's own blog or announcement, feed "official") over a re-post of the same story.
Prefer known outlets. Two items about the same story count once.

Write each post in the community manager's format:
- Bold only the headline and the lead-in word of a bullet. "-" bullets, one line each. Empty line between blocks.
- Links masked: [Text](<url>). Last line: -# Source: [Site](<url>). One short question right before it.
- No headings, emojis, italics or ALL CAPS. Plain friendly English, under 900 characters. Only facts from the title and description.
Templates: 1 AI news short (headline, 1-2 sentences, "For games: ...", question, source); 2 AI news key points (What / Who / Runs on / For games);
3 game news short (announcement + one line on the AI use); 5 other (what happened + "Why it matters: ...").

Do not repeat a topic from RECENT_DISCORD_POSTS.
Answer with JSON only: {"picks":[{"pick":"C<n>","template":"1|2|3|5","relevance":"one line: where exactly AI meets games","post":"<the post>"}]}
Up to 3 picks, best first (the first one with a usable image becomes the draft). An empty list if nothing qualifies: that is fine, we post rarely.`;

return [{ json: {
  mode: 'daily',
  candidates: list,
  feed_stats: stats,
  request_body: { model: 'claude-sonnet-5-5', max_tokens: 5000, system: RULES, messages: [{ role: 'user', content: JSON.stringify({ candidates: list, RECENT_DISCORD_POSTS: recent }) }] },
} }];
