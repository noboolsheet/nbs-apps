import { NextResponse } from 'next/server';
import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

// Todas las rutas de Better Auth: /api/auth/sign-in, /sign-up, /sign-out, /get-session, ...
const handler = toNextJsHandler(auth);

/**
 * Tope de intentos de login **global**, sin mirar la IP (F-48 #14). El límite de Better Auth va por IP y la IP sale de
 * `X-Forwarded-For`: detrás de Caddy es fiable (la reescribe), pero con el puerto alcanzable directamente la pone el
 * cliente, y una IP inventada por intento daba contraseñas ilimitadas. Con una sola cuenta, un tope común no molesta
 * a nadie: 20 intentos cada 5 minutos son ~5.800 al día, inútil para adivinar una contraseña. El coste, aceptado: un
 * atacante puede bloquear el login unos minutos (las sesiones abiertas siguen funcionando).
 */
const SIGN_IN_GLOBAL_LIMIT = 20;
const SIGN_IN_WINDOW_MS = 5 * 60_000;

export const GET = handler.GET;
export async function POST(req: Request) {
  if (new URL(req.url).pathname.endsWith('/sign-in/email')) {
    const rl = rateLimit('auth:sign-in:global', SIGN_IN_GLOBAL_LIMIT, SIGN_IN_WINDOW_MS);
    if (!rl.ok) {
      return NextResponse.json(
        { code: 'RATE_LIMITED', message: 'Demasiados intentos de acceso. Prueba dentro de unos minutos.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.retryAfterMs / 1000)) } },
      );
    }
  }
  return handler.POST(req);
}
