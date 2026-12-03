// n8n Code node "Build Publish" (workflow "Discord News · Buttons").
// Test channel: the draft message itself becomes the final post (no duplicate).
// Live channel: post the card to TARGET_CHANNEL and turn the draft into "Published to #channel by X".
const TEST = '1578016567084716293';
const dec = $('Decide').first().json;
const row = $('Load Draft').first().json;
const final = JSON.parse(row.payload || '{"components":[]}');
const api = 'https://discord.com/api/v10/channels/';
const copies = String(row.draft_messages || '').split('|').filter(Boolean).map(s => s.split(':'));
const out = [];
if (dec.target === TEST) {
  for (const [c, m] of copies) out.push({ json: { method: 'PATCH', url: api + c + '/messages/' + m, body: { components: final.components, allowed_mentions: { parse: [] } } } });
} else {
  out.push({ json: { method: 'POST', url: api + dec.target + '/messages', body: final } });
  for (const [c, m] of copies) out.push({ json: { method: 'PATCH', url: api + c + '/messages/' + m, body: { components: [{ type: 10, content: '-# Published to <#' + dec.target + '> by ' + dec.who }, ...final.components], allowed_mentions: { parse: [] } } } });
}
return out;
