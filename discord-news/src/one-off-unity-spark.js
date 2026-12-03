// One-off (3 Dec 2026): put the Unity Spark draft (picked by the strict preview) into #industry-news-test with the normal buttons.
const draft_id = 'd' + Date.now().toString(36);
const url = 'https://www.invenglobal.com/articles/29428/unity-spark-launches-closed-beta-for-ai-game-creation';
const image_url = 'https://static.invenglobal.com/upload/thumb/2026/12/03/c/n1796258527566649.jpg';
const text = [
  '**Unity Spark opens a closed beta for AI game creation**',
  '',
  'Unity announced on December 2 that it has launched the closed beta of Unity Spark, an AI-native game creation platform.',
  '',
  'For games: it is a new route into making games with AI, built by one of the biggest engine vendors.',
  '',
  'Would you try an AI-native tool like this for prototyping?',
  '',
  '-# Source: [Inven Global](<' + url + '>)',
].join('\n');
const lines = text.split('\n');
const card = { type: 17, accent_color: 0x5865F2, components: [
  { type: 10, content: '-# AI in games · Inven Global · 2 Dec' },
  { type: 12, items: [{ media: { url: image_url }, description: 'Unity Spark opens a closed beta for AI game creation' }] },
  { type: 10, content: lines.slice(0, -1).join('\n').trim() },
  { type: 14, divider: true, spacing: 1 },
  { type: 10, content: lines[lines.length - 1] },
  { type: 1, components: [{ type: 2, style: 5, label: 'Read on Inven Global', url }] },
] };
const final_payload = { flags: 32768, allowed_mentions: { parse: [] }, components: [card] };
const draft_payload = { flags: 32768 | 4096, allowed_mentions: { parse: [] }, components: [
  { type: 10, content: '-# Draft · AI in games · Inven Global · template 1\n-# Why: Unity launched an AI-native game creation platform (closed beta).\n-# Format check: OK' },
  card,
  { type: 1, components: [
    { type: 2, style: 3, label: 'Publish', custom_id: 'dn:pub:' + draft_id },
    { type: 2, style: 1, label: 'More news', custom_id: 'dn:more:' + draft_id },
    { type: 2, style: 4, label: 'Delete', custom_id: 'dn:del:' + draft_id },
  ] },
] };
return [{ json: { draft_id, url, image_url, text, draft_payload, final_payload } }];
