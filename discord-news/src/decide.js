// n8n Code node "Decide" (workflow "Discord News · Buttons").
// Draft buttons (Publish / Another one / Skip) and the /news command. Only the two news editors may use them.
// Drafts live in #industry-news-test. Published card goes to TARGET_CHANNEL.
// Now: #industry-news-test. Go live: TARGET_CHANNEL = '1407047528725086208' (#industry-news).
const TARGET_CHANNEL = '1578016567084716293';
const APPROVERS = ['487991802398507009', '373471835444084736']; // Skizzik, splash
const j = $input.first().json;
const eph = (text) => ({ type: 4, data: { flags: 64, content: text } });
if (!APPROVERS.includes(j.user_id)) return [{ json: { action: 'deny', response: eph('Only the news editors can use this.') } }];
if (j.type === 2) {
  if (j.command !== 'news') return [{ json: { action: 'ignore', response: eph('Unknown command.') } }];
  return [{ json: { action: 'command', response: eph('Making a news draft. It will show up in #industry-news-test in about a minute.') } }];
}
const [ns, action, draftId] = String(j.custom_id).split(':');
if (ns !== 'dn' || !draftId || !['pub', 'skip', 'next'].includes(action)) return [{ json: { action: 'ignore', response: eph('Unknown button.') } }];
return [{ json: {
  action,
  draft_id: draftId,
  target: TARGET_CHANNEL,
  who: j.user,
  response: { type: 6 }, // acknowledge; the draft copies are deleted right after
} }];
