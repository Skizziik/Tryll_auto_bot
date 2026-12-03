// n8n Code node "Check Post" (workflow "Discord News · Drafts").
// Reads Claude's answer, checks the post against the format rules and builds the draft message
// with Publish / Skip buttons for the private test channel.
const ctx = $('Collect Candidates').first().json;
const resp = $input.first().json;
const txt = (resp.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
const m = txt.match(/\{[\s\S]*\}/);
if (!m) throw new Error('Claude answer has no JSON: ' + txt.slice(0, 300));
let out;
try { out = JSON.parse(m[0]); } catch (e) { throw new Error('Claude JSON parse failed: ' + m[0].slice(0, 300)); }
if (!out.pick || out.pick === 'none' || !out.post) return [];

const post = String(out.post).replace(/\r/g, '').trim();
const tpl = String(out.template || (ctx.mode === 'weekly' ? '6' : ''));
const cand = ctx.candidates.find(c => c.id === out.pick) || null;
const refs = Array.isArray(out.refs) ? out.refs : [];

// ---- format check ----
const problems = [];
const lines = post.split('\n');
if (!/^\*\*[^*]+\*\*$/.test(lines[0] || '')) problems.push('first line must be the bold headline only');
// bold only in headline and bullet lead-ins
lines.slice(1).forEach((l, i) => {
  const boldCount = (l.match(/\*\*/g) || []).length / 2;
  if (boldCount === 0) return;
  const lead = /^(- |\d+\. )\*\*[^*]+\*\*/.test(l) && boldCount === 1;
  if (!lead) problems.push('bold outside headline/lead-in on line ' + (i + 2));
});
// italics: single * or _ around words
const noBold = post.replace(/\*\*[^*]+\*\*/g, '');
if (/(^|[\s(])\*[^*\s][^*]*\*(?=[\s.,!?)]|$)/m.test(noBold) || /(^|\s)_[^_\s][^_]*_(?=[\s.,!?]|$)/m.test(noBold)) problems.push('italics');
if (lines.some(l => /^#{1,6}\s/.test(l))) problems.push('heading (#)');
if (/\p{Extended_Pictographic}/u.test(post)) problems.push('emoji');
// links must be masked with <url>
const links = [...post.matchAll(/\[([^\]]+)\]\(([^)]*)\)/g)];
links.forEach(l => { if (!/^<https?:\/\/[^>]+>$/.test(l[2])) problems.push('link not in [Text](<url>) form: ' + l[1]); });
const bare = post.replace(/\[[^\]]+\]\(<[^>]+>\)/g, '');
if (/https?:\/\//.test(bare)) problems.push('bare url');
// question + source
const last = lines[lines.length - 1] || '';
if (ctx.mode !== 'weekly') {
  if (!/^-# Source: \[[^\]]+\]\(<https?:\/\/[^>]+>\)$/.test(last)) problems.push('last line must be -# Source: [Site](<url>)');
  const q = lines.filter(l => l.trim()).slice(-2, -1)[0] || '';
  if (!/\?\s*$/.test(q)) problems.push('no short question before the Source line');
  if (cand && !post.includes(cand.url)) problems.push('source url differs from the candidate url');
} else {
  if (!/\?\s*$/.test(last)) problems.push('roundup must end with a question');
}
if (lines.some(l => /^>/.test(l)) && lines.filter(l => /^>/.test(l)).length > 2) problems.push('quote longer than two lines');
if (/\b[A-Z]{2,}(?:\s+[A-Z]{2,}){2,}\b/.test(post)) problems.push('ALL CAPS phrase');
if (/\btryll\b/i.test(post)) problems.push('mentions Tryll');
if (post.length > 1900) problems.push('too long (' + post.length + ' chars)');

const draft_id = 'd' + Date.now().toString(36);
const kindLabel = ctx.mode === 'weekly' ? 'weekly roundup' : (cand ? cand.feed : 'post');
const info = [
  'Draft · ' + kindLabel + ' · template ' + tpl,
  cand ? 'Candidate: ' + cand.title + ' (' + cand.site + ')' : (refs.length ? 'Stories: ' + refs.join(', ') : ''),
  'Why: ' + (out.reason || '-'),
  problems.length ? 'Format check: ' + problems.join('; ') : 'Format check: OK',
].filter(Boolean).join('\n');

const payload = {
  content: post.slice(0, 2000),
  allowed_mentions: { parse: [] },
  embeds: [{ description: info.slice(0, 4000), color: problems.length ? 0xE67E22 : 0x5865F2 }],
  components: [{ type: 1, components: [
    { type: 2, style: 3, label: 'Publish', custom_id: 'dn:pub:' + draft_id },
    { type: 2, style: 2, label: 'Skip', custom_id: 'dn:skip:' + draft_id },
  ] }],
};

return [{ json: {
  draft_id,
  kind: ctx.mode,
  template: tpl,
  source_ref: ctx.mode === 'weekly' ? 'weekly:' + new Date().toISOString().slice(0, 10) : (cand ? cand.ref : ''),
  url: cand ? cand.url : '',
  text: post,
  problems,
  payload,
} }];
