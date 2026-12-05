import * as webPush from 'web-push';
import { sendAndPrune, type Subscription } from './push';

export interface PushPayload { title: string; body: string; icon: string; data: { suggestionId: string } }
export async function deliverPush(subscription: Subscription, payload: PushPayload, remove: (endpoint: string) => Promise<void>) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY, subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject || !/^(mailto:|https:\/\/)/.test(subject)) throw new Error('VAPID not configured');
  return sendAndPrune(subscription, item => webPush.sendNotification(item, JSON.stringify(payload), { vapidDetails: { subject, publicKey, privateKey }, TTL: 300 }), remove);
}
