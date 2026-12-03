// n8n Code node "Verify Signature" (workflow "Discord News · Buttons").
// Discord signs every interaction with Ed25519; requests with a bad signature must get 401.
const crypto = require('crypto');
const PUBLIC_KEY = '8fce21e69bf18047ece193fc4e166866a9f859e2b4234f6a5d7f980fb48c4474'; // Discord app > General Information > Public Key (not a secret)
const item = $input.first();
const h = item.json.headers || {};
const sig = String(h['x-signature-ed25519'] || '');
const ts = String(h['x-signature-timestamp'] || '');
let raw = '';
try { const buf = await this.helpers.getBinaryDataBuffer(0, 'data'); raw = buf.toString('utf8'); } catch (e) { raw = ''; }
let valid = false;
if (raw && sig && ts && /^[0-9a-f]{64}$/i.test(PUBLIC_KEY)) {
  try {
    const key = crypto.createPublicKey({ key: Buffer.from('302a300506032b6570032100' + PUBLIC_KEY, 'hex'), format: 'der', type: 'spki' });
    valid = crypto.verify(null, Buffer.from(ts + raw, 'utf8'), key, Buffer.from(sig, 'hex'));
  } catch (e) { valid = false; }
}
let body = {};
try { body = raw ? JSON.parse(raw) : (item.json.body || {}); } catch (e) { body = {}; }
const u = (body.member && body.member.user) || body.user || {};
return [{ json: {
  valid,
  type: body.type || 0,
  custom_id: (body.data && body.data.custom_id) || '',
  user: u.global_name || u.username || '',
  user_id: u.id || '',
  channel_id: body.channel_id || (body.channel && body.channel.id) || '',
  command: (body.data && body.data.name) || '',
  perms: (body.member && body.member.permissions) || '0',
  message_content: (body.message && body.message.content) || '',
} }];
