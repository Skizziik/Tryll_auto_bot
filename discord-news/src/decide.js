// n8n Code node "Decide" (workflow "Discord News · Buttons").
// Draft buttons and the /news command (anyone who sees #industry-news-test may use them):
//   Publish   - the news goes out (in the test channel the draft itself turns into the final post)
//   More news - make one more draft now; the current draft stays
//   Delete    - delete the draft; this news is never suggested again
// TARGET_CHANNEL = where Publish posts: #industry-news (LIVE since 7 Dec 2026). Test mode was '1578016567084716293'.
const TARGET_CHANNEL = '1407047528725086208';
const j = $input.first().json;
const eph = (text) => ({ type: 4, data: { flags: 64, content: text } });
// Anti-spam: one news search at a time (30 s), however many times More news or /news is pressed.
const state = $getWorkflowStaticData('global');
const busy = () => Date.now() - (state.lastSearch || 0) < 30000;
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
  // A private confirmation for whoever pressed: in the test channel Publish changes the draft in place, easy to miss.
  response: action === 'more' ? eph('Looking for more news. A new draft will show up here in about a minute.')
    : action === 'pub' ? eph(TARGET_CHANNEL === '1578016567084716293'
        ? 'Published. In #industry-news-test the draft itself becomes the final post: the draft note and the buttons disappear.'
        : 'Published to <#' + TARGET_CHANNEL + '>.')
    : eph('Deleted. This news will not be suggested again.'),
} }];
