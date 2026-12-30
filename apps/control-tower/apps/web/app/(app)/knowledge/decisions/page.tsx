import { redirect } from 'next/navigation';

/** Decisiones se mudó a Negocio (owner 2026-12-30). La ruta vieja se queda para no romper enlaces ni favoritos. */
export default function DecisionsRedirect() {
  redirect('/business/decisions');
}
