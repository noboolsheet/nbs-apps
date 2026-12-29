'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PORTFOLIO_CONFIDENTIALITY_CHECKS, confidentialityProgress } from '@ct/domain';
import { patchJson } from '@/lib/client';
import { toast } from '@/components/ui/toast';
import { t, type MessageKey } from '@/lib/i18n';

/**
 * Comprobación de confidencialidad (fase 10 UI/UX): cinco casillas que la owner marca antes de enseñar un trabajo
 * fuera. Cada casilla se guarda al marcarla. Desmarcar una cuando ya era publicable lo devuelve a «interno» en el
 * servidor, y aquí se avisa de que hay que retirarlo de donde esté publicado.
 */
export function ConfidentialityChecklist({ id, checks, checkedAt }: { id: string; checks: unknown; checkedAt: string | null }) {
  const router = useRouter();
  const [state, setState] = useState<Record<string, boolean>>(() => ({ ...((checks ?? {}) as Record<string, boolean>) }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { done, total, complete } = confidentialityProgress(state);

  async function toggle(key: string, value: boolean) {
    const previous = state;
    setState({ ...state, [key]: value });
    setBusy(true);
    setError(null);
    const res = await patchJson<{ demoted?: boolean }>(`/api/v1/portfolio-items/${id}/confidentiality`, { checks: { [key]: value } });
    setBusy(false);
    if (res.error) {
      setState(previous);
      setError(res.error.message);
      return;
    }
    if (res.data?.demoted) toast({ message: t('portfolio.confidentialityDemoted') });
    router.refresh();
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{t('portfolio.confidentialityTitle')}</legend>
      <p className={`text-xs font-medium ${complete ? 'text-success' : 'text-fg-muted'}`}>
        {complete && checkedAt
          ? t('portfolio.confidentialityDone', { when: checkedAt })
          : t('portfolio.confidentialityShort', { done, total })}
      </p>
      {PORTFOLIO_CONFIDENTIALITY_CHECKS.map((k) => (
        <label key={k} className="flex cursor-pointer items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[var(--primary)]"
            checked={state[k] === true}
            disabled={busy}
            onChange={(e) => void toggle(k, e.target.checked)}
          />
          <span>{t(`portfolio.check.${k}` as MessageKey)}</span>
        </label>
      ))}
      <p className="text-xs text-fg-subtle">{t('portfolio.confidentialityHint')}</p>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
