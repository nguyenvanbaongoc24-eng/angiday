export interface PushSubscription { id: string; endpoint: string; keys: { p256dh: string; auth: string } }
export interface PushPayload { title: string; body: string; icon: string; data: { suggestionId: string } }
