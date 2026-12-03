import { route } from '../../../lib/server/auth-runtime';
export const dynamic = 'force-dynamic';
export function DELETE(request: Request) { return route(handlers => handlers.deleteAccount(request)); }
