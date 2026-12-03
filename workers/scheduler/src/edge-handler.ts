interface Dependencies { secret: string; start(): Promise<unknown>; waitUntil(task: Promise<unknown>): void }
async function matches(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(a)), crypto.subtle.digest('SHA-256', encoder.encode(b))]);
  const x = new Uint8Array(left), y = new Uint8Array(right); let different = 0;
  for (let i = 0; i < x.length; i++) different |= x[i] ^ y[i];
  return different === 0;
}
export function createEdgeHandler(deps: Dependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    if (!deps.secret || deps.secret.length < 32) return new Response(null, { status: 503 });
    if (!(await matches(request.headers.get('x-angiday-cron') ?? '', deps.secret))) return new Response(null, { status: 401 });
    const task = Promise.resolve().then(() => deps.start()).catch(() => { console.error(JSON.stringify({ event: 'scheduler_unavailable' })); });
    deps.waitUntil(task);
    return new Response(null, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  };
}
