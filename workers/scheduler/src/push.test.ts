import { createECDH, generateKeyPairSync, randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { allowedEndpoint, parseRetryAfterMs, sendWebPush } from './push';

function keys() {
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = pair.privateKey.export({ format: 'jwk' });
  const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64url');
  const browser = createECDH('prime256v1'); browser.generateKeys();
  return { vapid: { subject: 'mailto:test@example.invalid', publicKey, privateKey: jwk.d! }, subscription: { id: 'fixture', endpoint: 'https://fcm.googleapis.com/fcm/send/fixture', keys: { p256dh: browser.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } } };
}
const payload = { title: 'Món', body: 'Quán', icon: '/icons/icon-192.png', data: { suggestionId: 'fixture' } };
describe('worker web push', () => {
  it('encrypts and sends using web crypto without following redirects and parses Retry-After', async () => {
    const { subscription, vapid } = keys();
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 429, headers: { 'Retry-After': '4' } }));
    expect(await sendWebPush(subscription, payload, vapid, fetcher)).toEqual({ status: 429, retryAfterMs: 4000 });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(parseRetryAfterMs('12')).toBe(12_000);
    expect(parseRetryAfterMs(null)).toBeUndefined();
  });
  it('allows Microsoft Edge WNS subdomains and rejects bare/spoofed hosts', async () => {
    const { subscription, vapid } = keys(); const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    expect(allowedEndpoint('https://wns2-ln2p.notify.windows.com/w/?token=abc')).toBe(true);
    expect(allowedEndpoint('https://notify.windows.com/w/?token=abc')).toBe(false);
    expect(allowedEndpoint('https://.notify.windows.com/w/?token=abc')).toBe(false);
    expect(await sendWebPush({ ...subscription, endpoint: 'https://wns2-ln2p.notify.windows.com/w/?token=abc' }, payload, vapid, fetcher)).toEqual({ status: 201 });
    await expect(sendWebPush({ ...subscription, endpoint: 'https://fcm.googleapis.com.evil.invalid/' }, payload, vapid, fetcher)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
