import { settingsRoute } from '../../../lib/server/settings-runtime';
export async function GET(request: Request) { return settingsRoute(request, 'getMappings'); }
export async function PUT(request: Request) { return settingsRoute(request, 'putMappings'); }
