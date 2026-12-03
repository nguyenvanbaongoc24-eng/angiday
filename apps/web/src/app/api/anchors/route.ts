import { settingsRoute } from '../../../lib/server/settings-runtime';
export async function GET(request: Request) { return settingsRoute(request, 'getAnchors'); }
export async function PUT(request: Request) { return settingsRoute(request, 'putAnchors'); }
export async function DELETE(request: Request) { return settingsRoute(request, 'deleteAnchors'); }
