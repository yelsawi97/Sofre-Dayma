import { put, head } from '@vercel/blob';

// Receives a client's answers from the Plan your day / Plan your event letters,
// keeps them in Sofre Dayma's private Blob store, and emails Sofre Dayma once
// when a letter is sent.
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
  if (b.data.status === 'sent') {
    try { await notify(kind, m[1], b.data); } catch (e) { console.error('notify failed', e); }
  }
  return Response.json({ ok: true });
}

async function notify(kind, id, d) {
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.warn('RESEND_API_KEY is not set: no email sent for', id); return; }
  const marker = `journeys/${kind}/${id}.emailed`;
  try { await head(marker); return; } catch { /* not emailed yet */ }

  const to = process.env.NOTIFY_EMAIL || 'sofredayma@gmail.com';
  const from = process.env.RESEND_FROM || 'Sofre Dayma <onboarding@resend.dev>';
  const who = (typeof d.couple === 'string' && d.couple.trim()) || 'A new client';
  const label = kind === 'event' ? 'event' : 'wedding';
  const call = d.callRequest && d.callRequest.wanted;
  const summary = typeof d.summary === 'string' && d.summary.trim()
    ? d.summary.slice(0, 60000)
    : 'The full answers are on sofredayma.com/admin';
  const emailMatch = summary.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const subject = `New ${label} letter · ${who}${call ? ' · would like a call' : ''}${d.sentEarly ? ' · sent early' : ''}`;
  const text = `${summary}\n\nAll letters: https://sofredayma.com/admin`;
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<div style="font-family:Georgia,serif;font-size:15px;line-height:1.55;color:#2a1a1a;white-space:pre-wrap">${esc(summary)}</div>`
    + `<p style="font-family:Georgia,serif;font-size:13px;color:#7a5a3a;margin-top:24px"><a href="https://sofredayma.com/admin" style="color:#6b1f24">Open all letters</a></p>`;

  const payload = { from, to: [to], subject, text, html };
  if (emailMatch) payload.reply_to = emailMatch[0];
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) { console.error('Resend error', r.status, await r.text()); return; }
  await put(marker, JSON.stringify({ at: new Date().toISOString() }), {
    access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json',
  });
}
