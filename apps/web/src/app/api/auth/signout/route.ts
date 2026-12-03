import { route } from '../../../../lib/server/auth-runtime';
export const dynamic = 'force-dynamic';
export function POST(request: Request) { return route(handlers => handlers.signOut(request)); }
