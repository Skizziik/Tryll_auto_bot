// n8n Code node "Decide" (workflow "Discord News · Buttons").
// Publish / Skip from the draft buttons. Only server admins may press them.
const TARGET_CHANNEL = '1578016567084716293'; // #industry-news-test. Go live: '1407047528725086208' (#industry-news)
const j = $input.first().json;
const [ns, action, draftId] = String(j.custom_id).split(':');
let isAdmin = false;
try { isAdmin = (BigInt(j.perms || '0') & 8n) === 8n; } catch (e) { isAdmin = false; }
const eph = (text) => ({ type: 4, data: { flags: 64, content: text } });
if (ns !== 'dn' || !draftId || !['pub', 'skip'].includes(action)) return [{ json: { action: 'ignore', response: eph('Unknown button.') } }];
if (!isAdmin) return [{ json: { action: 'deny', response: eph('Only server admins can publish news.') } }];
const note = action === 'pub' ? 'Published by ' + j.user + ' to <#' + TARGET_CHANNEL + '>' : 'Skipped by ' + j.user;
return [{ json: {
  action,
  draft_id: draftId,
  target: TARGET_CHANNEL,
  post_content: j.message_content,
  who: j.user,
  response: { type: 7, data: { content: j.message_content, embeds: [{ description: note, color: action === 'pub' ? 0x57F287 : 0x99AAB5 }], components: [], allowed_mentions: { parse: [] } } },
} }];
