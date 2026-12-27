'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FISCAL_OBLIGATION_STATUS } from '@ct/domain';
import { postJson } from '@/lib/client';
import { buttonCls } from '@/components/ui/button';
import { StatusSelect } from '@/components/ui/status-select';
import { t } from '@/lib/i18n';

/** Crea los vencimientos del forfettario para un año. Es idempotente: pulsarlo dos veces no duplica nada. */
export function GenerateFiscalCalendarButton({ year }: { year: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  async function run() {
    setBusy(true);
    setMsg(null);
    const res = await postJson<{ created: number }>('/api/v1/fiscal-obligations/generate', { year });
    setBusy(false);
    if (res.error) {
      setMsg({ text: res.error.message, error: true });
      return;
    }
    const n = res.data?.created ?? 0;
    setMsg({ text: n > 0 ? t('marifer.generated', { n: String(n) }) : t('marifer.generatedNone', { year: String(year) }) });
    router.refresh();
  }

  return (
    <span className="inline-flex items-center gap-3">
      <button type="button" onClick={() => void run()} disabled={busy} className={buttonCls('secondary', 'sm')}>
        {t('marifer.generate', { year: String(year) })}
      </button>
      {msg && <span className={`text-xs ${msg.error ? 'text-danger' : 'text-fg-muted'}`}>{msg.text}</span>}
    </span>
  );
}

/**
 * Pagado ↔ pendiente de un vencimiento. Manda además el **concepto** ya traducido del movimiento que se crea al
 * pagarlo (la capa de aplicación no escribe texto de interfaz, F-40).
 */
export function FiscalStatusControl({ id, current, concept }: { id: string; current: string; concept: string }) {
  return (
    <StatusSelect
      endpoint={`/api/v1/fiscal-obligations/${id}/status`}
      current={current}
      options={FISCAL_OBLIGATION_STATUS}
      extra={{ concept }}
    />
  );
}
