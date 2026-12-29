'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { btnPrimary } from '@/components/ui/button';
import { createLabel } from '@/lib/record-registry';
import { enumLabel } from '@/lib/labels';

/**
 * «＋ Registrar movimiento» **empieza por el tipo** (plan UI/UX, fase 8): Ingreso, Gasto, F24, INPS u Otro. Cada
 * opción abre el panel con la categoría ya puesta (`&set=category:<código>`), y el panel enseña sólo los campos de
 * esa categoría (cliente y factura si entra; a quién se paga si sale). El bollo sigue en el desplegable del panel.
 */
const TYPES = ['INCOME', 'EXPENSE', 'TAX', 'INPS', 'OTHER'] as const;

export function NewMovementMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const open = (category: string) => {
    const params = new URLSearchParams(search.toString());
    params.set('rec', 'payment:new');
    params.set('set', `category:${category}`);
    params.delete('in');
    params.delete('focus');
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };
  return (
    <DropdownMenu
      label={createLabel('payment')}
      trigger={
        <span className="flex items-center gap-1">
          ＋ {createLabel('payment')} <ChevronDown className="size-4" aria-hidden />
        </span>
      }
      triggerClassName={`shrink-0 ${btnPrimary}`}
      items={TYPES.map((c) => ({ label: enumLabel(c), onSelect: () => open(c) }))}
    />
  );
}
