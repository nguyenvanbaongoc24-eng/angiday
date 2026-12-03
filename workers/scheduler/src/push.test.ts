import { createECDH, generateKeyPairSync, randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { sendWebPush } from './push';

function keys() {
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = pair.privateKey.export({ format: 'jwk' });
  const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64url');
  const browser = createECDH('prime256v1'); browser.generateKeys();
  return { vapid: { subject: 'mailto:test@example.invalid', publicKey, privateKey: jwk.d! }, subscription: { id: 'fixture', endpoint: 'https://fcm.googleapis.com/fcm/send/fixture', keys: { p256dh: browser.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } } };
}
const payload = { title: 'Món', body: 'Quán', icon: '/icons/icon-192.png', data: { suggestionId: 'fixture' } };
describe('worker web push', () => {
  it('encrypts and sends using web crypto without following redirects', async () => {
    const { subscription, vapid } = keys(); const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    expect(await sendWebPush(subscription, payload, vapid, fetcher)).toBe(201);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: 'POST', redirect: 'manual' });
  });
  it('never sends to untrusted or spoofed hosts', async () => {
    const { subscription, vapid } = keys(); const fetcher = vi.fn();
    await expect(sendWebPush({ ...subscription, endpoint: 'https://fcm.googleapis.com.evil.invalid/' }, payload, vapid, fetcher)).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
