import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { captureViaChannel } from '@ct/application';
import { errorResponse, parseId } from '@/lib/api';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** Extrae el token de `Authorization: Bearer <token>` o `X-Inbox-Token`. */
function readToken(req: Request): string {
  const auth = req.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return req.headers.get('x-inbox-token')?.trim() ?? '';
}

/**
 * Tope del cuerpo: el esquema admite 20.000 caracteres de contenido (hasta ~80 KB en UTF-8) más título y URL. Sin
 * tope, cualquiera —el endpoint no pide sesión— podía mandar cientos de MB que se leían enteros antes de mirar el
 * token (F-48 #15).
 */
const MAX_BODY_BYTES = 128 * 1024;

/** Lee el cuerpo como mucho hasta `max` bytes; `null` si se pasa (también sin `Content-Length`, en chunked). */
async function readCappedText(req: Request, max: number): Promise<string | null> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > max) return null;
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Webhook de captura del Inbox (Fase 7). SIN sesión: se autentica con el token del canal. Lo usan
 * herramientas externas (n8n/email/extensión…). Rate-limit por canal.
 */
export async function POST(req: Request, { params }: { params: Promise<{ channelId: string }> }) {
  try {
    // El `channelId` lo elige quien llama (cualquier UUID vale para el formato), así que la cubeta por canal no
    // frena a quien cambia de UUID en cada petición: por eso hay además una cubeta común a todo el webhook.
    const { channelId } = await params;
    parseId(channelId, 'canal');
    const rl = rateLimit('inbox:webhook', 60, 10_000);
    const rlChannel = rl.ok ? rateLimit(`inbox:${channelId}`) : rl;
    if (!rlChannel.ok) {
      return NextResponse.json(
        { error: { code: 'RATE_LIMITED', kind: 'TRANSIENT', message: 'demasiadas peticiones' } },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(rlChannel.retryAfterMs / 1000)) } },
      );
    }
    const token = readToken(req);
    const text = await readCappedText(req, MAX_BODY_BYTES);
    if (text === null) {
      return NextResponse.json(
        { error: { code: 'PAYLOAD_TOO_LARGE', kind: 'VALIDATION', message: 'el cuerpo pasa de 128 KB' } },
        { status: 413 },
      );
    }
    let body: unknown = {};
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      body = {};
    }
    const row = await captureViaChannel(getDb(), channelId, token, body);
    return NextResponse.json({ data: { id: row.id, status: row.status } }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
