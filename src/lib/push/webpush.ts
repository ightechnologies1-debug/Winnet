import crypto from 'node:crypto';

/**
 * Minimal Web Push sender (RFC 8030 + VAPID RFC 8292) for payload-less pushes.
 * The service worker fetches the message text itself, so nothing is encrypted here.
 */
const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url');

function vapidKey(publicKey: string, privateD: string) {
  const raw = Buffer.from(publicKey, 'base64url'); // 65 bytes: 0x04 | X | Y
  if (raw.length !== 65 || raw[0] !== 4) throw new Error('Invalid VAPID public key');
  return crypto.createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)), d: privateD },
    format: 'jwk',
  });
}

export function vapidHeader(endpoint: string, publicKey: string, privateD: string, subject: string) {
  const aud = new URL(endpoint).origin;
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const sig = crypto.sign('sha256', Buffer.from(`${header}.${payload}`), { key: vapidKey(publicKey, privateD), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${header}.${payload}.${b64u(sig)}, k=${publicKey}`;
}

export async function sendEmptyPush(endpoint: string, auth: string): Promise<number> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: auth, TTL: '86400', Urgency: 'normal', 'Content-Length': '0' },
      signal: AbortSignal.timeout(10_000),
    });
    return res.status;
  } catch {
    return 0;
  }
}
