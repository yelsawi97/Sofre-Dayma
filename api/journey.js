import { put } from '@vercel/blob';

// Receives a client's answers from the Plan your day / Plan your event letters
// and keeps them in Sofre Dayma's private Blob store.
export async function POST(request) {
  let b;
  try { b = await request.json(); } catch { return new Response('Bad request', { status: 400 }); }
  const kind = b && b.kind === 'event' ? 'event' : 'wedding';
  const m = /^journeys\/([A-Za-z0-9_-]{4,80})$/.exec((b && b.path) || '');
  if (!m || !b.data || typeof b.data !== 'object') return new Response('Bad request', { status: 400 });
  const body = JSON.stringify({ kind, receivedAt: new Date().toISOString(), ...b.data });
  if (body.length > 300000) return new Response('Too large', { status: 413 });
  await put(`journeys/${kind}/${m[1]}.json`, body, {
    access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json',
  });
  return Response.json({ ok: true });
}
