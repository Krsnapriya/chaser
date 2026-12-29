// Verification approval: only the case owner's own device can approve, once, for exactly what was asked.
// Runs in the browser (and in tests). Synthetic only: it authenticates nothing real.
const enc = new TextEncoder();
async function hmac(keyBytes, msg) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function makeDevice(name) { return { name, key: crypto.getRandomValues(new Uint8Array(32)) }; }

// The institution's request, as Chaser shows it to the user. scope = exactly what is being verified.
export function makeRequest({ caseId, owner, scope, ttlMs = 120000, now = Date.now() }) {
  return { id: [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join(''), caseId, owner: owner.name, scope, expires: now + ttlMs };
}
const payload = (r) => `${r.id}|${r.caseId}|${r.owner}|${r.scope}|${r.expires}`;

// What tapping "Approve" on a device produces.
export async function approve(device, req) { return { req: { ...req }, by: device.name, sig: await hmac(device.key, payload(req)) }; }

// The checker holds the owner's registered device key (enrolled earlier). Returns {ok, reason}.
export async function verify(approval, { original, ownerDevice, used, now = Date.now() }) {
  if (!approval || !approval.sig) return { ok: false, reason: 'No approval from the account holder\'s device. Codes typed or spoken on a call are never accepted.' };
  if (used.has(original.id)) return { ok: false, reason: 'Replay: this request was already approved once. Each request can be approved only one time.' };
  if (payload(approval.req) !== payload(original)) return { ok: false, reason: 'Changed request: the approval is for a different case, amount or scope than the one shown to the user.' };
  if (now > original.expires) return { ok: false, reason: 'Expired: the request timed out. The user must start a new one.' };
  if (approval.sig !== await hmac(ownerDevice.key, payload(original))) return { ok: false, reason: `Wrong person: approved on "${approval.by}", which is not the account holder's registered device.` };
  used.add(original.id);
  return { ok: true, reason: 'Approved by the account holder on their own registered device, for exactly this request. Chaser never saw a code.' };
}
