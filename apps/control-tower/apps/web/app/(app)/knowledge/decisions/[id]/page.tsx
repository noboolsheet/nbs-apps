import { redirect } from 'next/navigation';

/** Decisiones se mudó a Negocio (owner 2026-12-30). La ruta vieja se queda para no romper enlaces. */
export default async function DecisionRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/business/decisions/${id}`);
}
