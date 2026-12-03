// n8n Code node "Collect Candidates" (workflow "Discord News · Drafts").
// Builds the candidate list (fresh stories from the Telegram news bot + gaming/industry RSS)
// and the Claude request that picks one item and writes the Discord post.
const H = 3600e3;
const now = Date.now();
let isWeekly = false;
try { isWeekly = $('Weekly Schedule').isExecuted === true; } catch (e) { isWeekly = false; }
const windowH = isWeekly ? 7 * 24 : 72; // the card shows the article date

const norm = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('#')[0].split('?')[0].replace(/\/+$/, '');
const host = (u) => { const m = String(u || '').match(/^https?:\/\/(?:www\.)?([^\/?#]+)/i); return m ? m[1] : ''; };

const stories = $('Load Stories').all().map(i => i.json).filter(s => s && s.story_id);
const posts = $('Load Posts').all().map(i => i.json).filter(p => p && p.draft_id);
const sources = $('Load Sources').all().map(i => i.json).filter(s => s && s.active === true && s.feed_url);

const usedRefs = new Set(posts.map(p => p.source_ref).filter(Boolean));
const usedUrls = new Set(posts.map(p => norm(p.url)).filter(Boolean));

const cands = [];
const add = (c) => { c.id = 'C' + (cands.length + 1); cands.push(c); };

// 1) Stories already found and checked by the Telegram news bot (AI, models, research, AI in games).
for (const s of stories) {
  const t = Date.parse(s.first_sent);
  if (isNaN(t) || now - t > windowH * H) continue;
  if (/news\.google\.com/i.test(s.url || '')) continue; // opaque redirect links, not good for Discord
  const ref = 'story:' + s.story_id;
  if (usedRefs.has(ref) || usedUrls.has(norm(s.url))) continue;
  add({ ref, feed: 'ai-news', bucket: s.bucket, title: s.headline, about: s.summary, url: s.url, site: host(s.url), date: s.first_sent });
}

// 2) Gaming and industry RSS (only for Discord).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const dec = (s) => (s || '').replace(/<!\[CDATA\[([^]*?)\]\]>/g, '$1').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10))).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const strip = (s) => dec(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const pick = (b, tags) => { for (const t of tags) { const m = b.match(new RegExp('<' + t + '[^>]*>([^]*?)<\\/' + t + '>', 'i')); if (m) return m[1]; } return ''; };
const feedStats = [];
for (const s of sources) {
  let body = '';
  try {
    const res = await this.helpers.httpRequest({ url: s.feed_url, returnFullResponse: true, timeout: 20000, headers: { 'User-Agent': UA, 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' } });
    body = (res.body || '').toString();
  } catch (e) { feedStats.push(s.name + ': failed'); continue; }
  const isAtom = /<entry[\s>]/.test(body) && !/<item[\s>]/.test(body);
  const blocks = (body.match(isAtom ? /<entry[\s>][^]*?<\/entry>/gi : /<item[\s>][^]*?<\/item>/gi) || []).slice(0, 20);
  let n = 0;
  for (const b of blocks) {
    const title = strip(pick(b, ['title']));
    let link = strip(pick(b, ['link']));
    if (!link) { const lm = b.match(/<link[^>]*href=["']([^"']+)["']/i); if (lm) link = lm[1]; }
    const raw = strip(pick(b, ['pubDate', 'published', 'updated', 'dc:date']));
    const t = Date.parse(raw);
    if (n >= 10) break; // max 10 per feed, so one busy site does not crowd out the rest
    if (!title || !link || isNaN(t) || now - t > windowH * H) continue;
    const url = link.trim().split('#')[0];
    if (usedUrls.has(norm(url))) continue;
    let about = strip(pick(b, ['description', 'summary']));
    if (about.length > 200) about = about.slice(0, 200);
    add({ ref: 'rss:' + norm(url), feed: s.kind, title, about, url, site: s.name, date: new Date(t).toISOString() });
    n++;
  }
  feedStats.push(s.name + ': ' + n);
}

// Recent Discord posts: do not repeat the same topic.
const recent = posts
  .filter(p => now - Date.parse(p.created_at || 0) < 14 * 24 * H)
  .sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))
  .map(p => ({ status: p.status, category: p.category || '', site: host(p.url), headline: String(p.text || '').split('\n')[0] }));
const publishedThisWeek = posts
  .filter(p => p.status === 'published' && now - Date.parse(p.decided_at || p.created_at || 0) < 7 * 24 * H)
  .map(p => ({ headline: String(p.text || '').split('\n')[0], url: p.url }));

const list = cands.slice(0, 170); // may be empty: Claude then answers none

const RULES = `You write news posts for the Discord server of Tryll Engine (on-device AI for games). The audience: game developers, modders and players interested in AI in games.

FORMAT RULES (strict, from the community manager):
- Bold: only the headline and the lead-in word of a bullet. Nothing else.
- Lists: "-" for points, "1." for a roundup. One line per bullet.
- Empty line between blocks (headline, summary, list, ending).
- Links: masked, no preview: [Text](<url>)
- Source: last line, as small text: -# Source: [Site](<url>)
- ">" quote: only for a real quote from a person, one or two lines. Never invent a quote.
- End with one short question (the line right before the Source line).
- No headings (#), no emojis, no italics, no ALL CAPS.
- Plain, friendly English. Short. The whole post under 900 characters.

TEMPLATES (pick the one that fits):
1. AI news, short:
**[AI company] releases [model or tool]**

[One or two sentences: what it does, in plain words.]

For games: [one line on what this could mean for NPCs, voice or dev tools].

[Short question]

-# Source: [Site](<link>)

2. AI news, key points:
**[Headline in plain words]**

[One sentence summary.]

- **What:** [the news in one line]
- **Who:** [company or researchers]
- **Runs on:** [cloud, local GPU, phone, etc.]
- **For games:** [one line]

Would you use this in a game?

-# Source: [Site](<link>)

3. Gaming news, short:
**[Studio] announces [game or update]**

[One or two sentences: what it is and when it's out.]

[Optional: one line if it uses AI in an interesting way.]

Anyone planning to play it?

-# Source: [Site](<link>)

4. Gaming news, key points:
**[Headline in plain words]**

[One sentence summary.]

- **Game:** [name]
- **Studio:** [name]
- **Platforms:** [PC, console, etc.]
- **Release:** [date or "out now"]

What do you think?

-# Source: [Site](<link>)

5. Other news (hardware, events, industry):
**[Headline in plain words]**

[One or two sentences: what happened.]

Why it matters: [one line for game devs or players].

[Short question]

-# Source: [Site](<link>)

WHAT TO PICK. The channel is a mix, like the community manager's templates: about half AI news (templates 1-2),
about half gaming news (templates 3-4), sometimes other news (template 5: hardware, events, industry, engines).
- AI news (category "AI in games" or "AI"): AI inside games (AI NPCs, voice, companions, generative content, AI-driven
  mechanics, mods that add AI to games); fun or surprising AI tools and demos people want to try; voice, image, video
  and 3D generation that creators use; notable AI models, especially small ones that run on a normal PC.
  Skip routine model drops nobody will try, research papers without a demo, benchmarks, GPU kernel tricks, AI business news.
- Gaming news (category "Gaming"): big announcements, release dates, big updates, surprise launches, notable indie hits.
- Other (category "Dev tools" or "Industry"): engine releases and features, hardware for gamers and devs, big events.
A post must make a normal gamer or game dev say "oh, cool". If the best candidate is dull, answer none.
VARIETY: RECENT_DISCORD_POSTS is newest first. If the latest post was gaming, prefer AI news now, and the other way round.
Do not pick the same category as the two latest posts or the same site as the latest post if a good alternative exists.

CONTENT RULES:
- Only facts from the candidate's title and description. Never invent dates, platforms, numbers or names. If a key-points field is unknown, use the short template instead.
- Do not mention Tryll Engine. Do not promote competing AI-NPC middleware (Inworld, Convai, Artificial Agency, NVIDIA ACE as a product pitch): skip such items.
- Skip funding, layoffs, lawsuits, opinion pieces, listicles, deals and sales, guides, reviews of old games.
- The Source line uses the candidate's site name and exact url.`;

let task;
if (isWeekly) {
  task = `Write the WEEKLY ROUNDUP with template 6:
**This week in AI and games**

AI:
1. **[Story]**: [one line]. [Read more](<link>)
2. **[Story]**: [one line]. [Read more](<link>)

Gaming:
3. **[Story]**: [one line]. [Read more](<link>)
4. **[Story]**: [one line]. [Read more](<link>)

Also:
5. **[Story]**: [one line]. [Read more](<link>)

Which one caught your eye?

Pick the 5 best stories of the week (3 to 6 is fine, keep the sections; drop a section if it has nothing good). Prefer stories already published on the server this week (PUBLISHED_THIS_WEEK), then the best candidates. The roundup has no Source line.
Answer with JSON only: {"pick":"weekly","refs":["C1","C7"],"template":"6","category":"Weekly roundup","post":"<the post>","reason":"<one line, why these>"}`;
} else {
  task = `Pick the ONE best candidate for the server today, following WHAT TO PICK. Do not repeat a topic from RECENT_DISCORD_POSTS. If nothing is good enough, answer {"pick":"none","reason":"..."}.
Otherwise answer with JSON only: {"pick":"C<n>","template":"1-5","category":"AI in games | Gaming | Dev tools | AI | Industry","post":"<the post>","reason":"<one line, why this one>"}`;
}

const user = JSON.stringify({ candidates: list, RECENT_DISCORD_POSTS: recent, PUBLISHED_THIS_WEEK: isWeekly ? publishedThisWeek : undefined });

return [{
  json: {
    mode: isWeekly ? 'weekly' : 'daily',
    candidates: list,
    feed_stats: feedStats,
    request_body: {
      model: 'claude-sonnet-5-5',
      max_tokens: 2000,
      system: RULES + '\n\n' + task,
      messages: [{ role: 'user', content: user }]
    }
  }
}];
