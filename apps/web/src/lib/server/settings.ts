import { z } from 'zod';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const theme = z.object({ themeId: z.enum(['aurora', 'violet', 'glass', 'sunset', 'mono']), layout: z.enum(['big', 'compact']), blurPx: z.number().int().min(0).max(40), radiusPx: z.number().int().min(0).max(40) });
const settingsSchema = z.object({
  avoid: z.array(z.enum(['thitcho', 'vit', 'haisan', 'cay', 'noitang', 'thitbo'])).max(6),
  mealTimes: z.object({ sang: time, trua: time, toi: time }),
  leadMinutes: z.union([z.literal(15), z.literal(30), z.literal(45)]),
  repeatWindowDays: z.union([z.literal(7), z.literal(30)]), minRating: z.number().min(3.5).max(4.8).multipleOf(0.1),
  locationConsentGranted: z.boolean(), locationConsentUpdatedAt: z.string().datetime({ offset: true }).nullable(), onboardingCompleted: z.boolean(), themePrefs: theme.optional(), quietMode: z.boolean().optional(),
});
const anchorSchema = z.object({ key: z.enum(['home', 'work']), label: z.string().trim().min(1).max(100), address: z.string().trim().max(300), lat: z.number().min(-90).max(90).nullable(), lng: z.number().min(-180).max(180).nullable() }).refine(a => (a.lat === null) === (a.lng === null));
const anchorsSchema = z.array(anchorSchema).max(2).refine(a => new Set(a.map(x => x.key)).size === a.length).transform(a => a.map(x => ({ ...x, lat: x.lat === null ? null : Math.round(x.lat * 1000) / 1000, lng: x.lng === null ? null : Math.round(x.lng * 1000) / 1000 })));
const mappingsSchema = z.object({ sang: z.enum(['home', 'work']), trua: z.enum(['home', 'work']), toi: z.enum(['home', 'work']) }).strict();
export type Settings = z.infer<typeof settingsSchema>;
export type Anchor = z.infer<typeof anchorSchema>;
export type Mappings = z.infer<typeof mappingsSchema>;
export class SettingsConflictError extends Error {}
interface Dependencies {
  origin: string; user(): Promise<string | null>;
  loadSettings(userId: string): Promise<Settings | null>; saveSettings(userId: string, settings: Settings): Promise<void>;
  deleteSettings(userId: string): Promise<void>;
  loadAnchors(userId: string): Promise<Anchor[]>; saveAnchors(userId: string, anchors: Anchor[]): Promise<void>;
  loadMappings(userId: string): Promise<Partial<Mappings>>; saveMappings(userId: string, mappings: Mappings): Promise<void>;
}
function json(body: unknown, status = 200) { return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } }); }
export function createSettingsHandlers(deps: Dependencies) {
  async function handle(request: Request, resource: 'settings' | 'anchors' | 'mappings', write: boolean) {
    if (write && request.headers.get('origin') && request.headers.get('origin') !== deps.origin) return json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
    if (write && request.method !== 'DELETE' && request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return json({ error: 'Yêu cầu phải dùng JSON.' }, 415);
    try {
      const userId = await deps.user();
      if (!userId) return json({ error: 'Vui lòng đăng nhập.' }, 401);
      if (request.method === 'DELETE') { if (resource === 'settings') await deps.deleteSettings(userId); else if (resource === 'anchors') await deps.saveAnchors(userId, []); return json({ ok: true }); }
      if (!write) {
        if (resource === 'settings') return json({ settings: await deps.loadSettings(userId) });
        if (resource === 'anchors') return json({ anchors: await deps.loadAnchors(userId) });
        return json({ mappings: await deps.loadMappings(userId) });
      }
      let body: unknown;
      try { body = await request.json(); } catch { return json({ error: 'Dữ liệu không hợp lệ.' }, 400); }
      const raw = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>)[resource] : undefined;
      if (resource === 'settings') { const parsed = settingsSchema.safeParse(raw); if (!parsed.success) return json({ error: 'Cài đặt không hợp lệ.' }, 400); await deps.saveSettings(userId, parsed.data); }
      else if (resource === 'anchors') { const parsed = anchorsSchema.safeParse(raw); if (!parsed.success) return json({ error: 'Điểm neo không hợp lệ.' }, 400); await deps.saveAnchors(userId, parsed.data); }
      else { const parsed = mappingsSchema.safeParse(raw); if (!parsed.success) return json({ error: 'Điểm neo cho bữa không hợp lệ.' }, 400); await deps.saveMappings(userId, parsed.data); }
      return json({ ok: true });
    } catch (error) {
      if (error instanceof SettingsConflictError) return json({ error: 'Cần đồng ý vị trí và chọn điểm neo hợp lệ.', code: 'settings_conflict' }, 409);
      return json({ error: 'Dịch vụ cài đặt chưa sẵn sàng.' }, 503);
    }
  }
  return { getSettings: (r: Request) => handle(r, 'settings', false), putSettings: (r: Request) => handle(r, 'settings', true), deleteSettings: (r: Request) => handle(r, 'settings', true), getAnchors: (r: Request) => handle(r, 'anchors', false), putAnchors: (r: Request) => handle(r, 'anchors', true), deleteAnchors: (r: Request) => handle(r, 'anchors', true), getMappings: (r: Request) => handle(r, 'mappings', false), putMappings: (r: Request) => handle(r, 'mappings', true) };
}
