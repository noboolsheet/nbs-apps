import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

/**
 * **Pagos ya no existe como sección** (M49, ADR-011): sus movimientos viven en **MariFer › Movimientos**. Esta ruta
 * se queda para no romper enlaces guardados ni el aviso antiguo de «pagos retrasados» (`?ver=retrasados`), y
 * conserva el panel abierto si el enlace traía uno (`?rec=`).
 */
export default async function PaymentsRedirect({ searchParams }: { searchParams: Promise<{ rec?: string }> }) {
  const { rec } = await searchParams;
  redirect(`/marifer?tab=movimientos${rec ? `&rec=${encodeURIComponent(rec)}` : ''}`);
}
