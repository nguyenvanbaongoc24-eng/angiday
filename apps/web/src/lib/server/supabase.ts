import { createServiceClient, createUserClient } from './server-client';
import { InvalidDishError } from './handlers';
import { suggestionRepository, type Session } from './suggestion-repository';

export async function authenticate(): Promise<Session | null> {
  const client = await createUserClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, client };
}
export function repository(session: Session) { return suggestionRepository(session, createServiceClient); }
export async function recordHistory(session: Session, dishId: string) {
  const { error } = await session.client.from('eat_history').insert({ user_id: session.id, dish_id: dishId, eaten_at: new Date().toISOString() });
  if (error?.code === '23503') throw new InvalidDishError();
  if (error) throw new Error('Unable to save history');
}
