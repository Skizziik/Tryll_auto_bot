// n8n Code node "Decide" (workflow "Discord News · Buttons").
// Draft buttons and the /news command (anyone who sees #industry-news-test may use them):
//   Publish   - the news goes out (in the test channel the draft itself turns into the final post)
//   More news - make one more draft now; the current draft stays
//   Delete    - delete the draft; this news is never suggested again
// TARGET_CHANNEL now = #industry-news-test. Go live: '1407047528725086208' (#industry-news).
const TARGET_CHANNEL = '1578016567084716293';
const j = $input.first().json;
const eph = (text) => ({ type: 4, data: { flags: 64, content: text } });
// Anti-spam: one news search at a time (90 s), however many times More news or /news is pressed.
const state = $getWorkflowStaticData('global');
const busy = () => Date.now() - (state.lastSearch || 0) < 90000;
const wait = [{ json: { action: 'wait', response: eph('Already looking for news, the draft will show up in a minute.') } }];
if (j.type === 2) {
  if (j.command !== 'news') return [{ json: { action: 'ignore', response: eph('Unknown command.') } }];
  if (busy()) return wait;
  state.lastSearch = Date.now();
  return [{ json: { action: 'more', response: eph('Looking for news. A draft will show up here in about a minute.') } }];
}
let [ns, action, draftId] = String(j.custom_id).split(':');
action = { skip: 'del', next: 'more' }[action] || action; // buttons of older drafts
if (ns !== 'dn' || !draftId || !['pub', 'del', 'more'].includes(action)) return [{ json: { action: 'ignore', response: eph('Unknown button.') } }];
if (action === 'more') {
  if (busy()) return wait;
  state.lastSearch = Date.now();
}
return [{ json: {
  action,
  draft_id: draftId,
  target: TARGET_CHANNEL,
  who: j.user,
  response: action === 'more' ? eph('Looking for more news. A new draft will show up here in about a minute.') : { type: 6 },
} }];
