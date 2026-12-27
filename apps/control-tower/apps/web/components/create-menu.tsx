'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { DropdownMenu, type DropdownItem } from './ui/dropdown-menu';
import { createLabel, globalCreateGroups } from '@/lib/record-registry';
import { t } from '@/lib/i18n';

/**
 * «＋ Crear» junto a la lupa (plan UI/UX, fase 2): crear cualquier cosa desde cualquier página, sin ir antes a su
 * lista. Abre el mismo panel lateral que el botón de cada lista (`?rec=<entidad>:new`) **sobre la página en la que
 * estás**, así que al crear no pierdes el sitio.
 *
 * Lo que sale lo decide el registro (`globalCreateGroups`). El CRM no se crea en CT (ADR-009): en su lugar, si se
 * conoce la dirección de Twenty, se ofrece abrirlo.
 */
/** Evento para abrir el menú desde fuera (el atajo `N`). */
export const OPEN_CREATE_EVENT = 'ct:open-create';

export function CreateMenu({ twentyUrl }: { twentyUrl: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  function open(entity: string) {
    const params = new URLSearchParams(search.toString());
    params.set('rec', `${entity}:new`);
    params.delete('in');
    params.delete('set');
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  const items: DropdownItem[] = globalCreateGroups().flatMap((g) =>
    g.entities.map((entity) => ({
      group: g.section,
      label: createLabel(entity),
      onSelect: () => open(entity),
    })),
  );
  if (twentyUrl) {
    items.push({
      group: t('nav.crm'),
      label: t('create.openTwenty'),
      onSelect: () => window.open(twentyUrl, '_blank', 'noopener,noreferrer'),
    });
  }

  return (
    <DropdownMenu
      items={items}
      align="left"
      openOn={OPEN_CREATE_EVENT}
      label={t('create.menu')}
      trigger={<Plus size={16} aria-hidden />}
      triggerClassName="rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
    />
  );
}
