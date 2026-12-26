import { list, get } from '@vercel/blob';

// Lists every saved letter. Requires the ADMIN_PASSWORD set in Vercel.
export async function GET(request) {
  const pass = process.env.ADMIN_PASSWORD;
  const given = request.headers.get('x-admin-password') || '';
  if (!pass) return new Response('Set ADMIN_PASSWORD in Vercel first.', { status: 503 });
  if (given !== pass) return new Response('Wrong password', { status: 401 });
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix: 'journeys/', cursor, limit: 1000 });
    for (const blob of page.blobs) {
      if (!blob.pathname.endsWith('.json')) continue;
      const r = await get(blob.pathname, { access: 'private' });
      if (r && r.statusCode === 200) {
        try { out.push(JSON.parse(await new Response(r.stream).text())); } catch {}
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  out.sort((a, b) => String(b.updatedAt || b.receivedAt).localeCompare(String(a.updatedAt || a.receivedAt)));
  return Response.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
