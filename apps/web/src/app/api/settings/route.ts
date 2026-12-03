import { settingsRoute } from '../../../lib/server/settings-runtime';
export async function GET(request: Request) { return settingsRoute(request, 'getSettings'); }
export async function PUT(request: Request) { return settingsRoute(request, 'putSettings'); }
export async function DELETE(request: Request) { return settingsRoute(request, 'deleteSettings'); }
