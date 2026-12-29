'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { selectableStatus, PORTFOLIO_ITEM_STATUS, PORTFOLIO_ITEM_VISIBILITY } from '@ct/domain';
import { patchJson } from '@/lib/client';
import { enumLabel } from '@/lib/labels';
import { fieldCls } from '@/components/ui/input';
import { buttonCls } from '@/components/ui/button';
import { useFormAction } from '@/lib/use-form-action';
import { t } from '@/lib/i18n';

const inputCls = fieldCls;

export function PortfolioStatusControl({ id, current }: { id: string; current: string }) {
  const { error, busy, run } = useFormAction();
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <select aria-label={t('field.status')} className={inputCls} value={current} disabled={busy} onChange={(e) => run(() => patchJson(`/api/v1/portfolio-items/${id}/status`, { status: e.target.value }))}>
        {selectableStatus(PORTFOLIO_ITEM_STATUS).map((s) => <option key={s} value={s}>{enumLabel(s)}</option>)}
      </select>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </span>
  );
}

export function PortfolioVisibilityControl({ id, current }: { id: string; current: string }) {
  const { error, busy, run } = useFormAction();
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <select aria-label={t('field.visibility')} className={inputCls} value={current} disabled={busy} onChange={(e) => run(() => patchJson(`/api/v1/portfolio-items/${id}/visibility`, { visibility: e.target.value }))}>
        {PORTFOLIO_ITEM_VISIBILITY.map((v) => <option key={v} value={v}>{enumLabel(v)}</option>)}
      </select>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </span>
  );
}

/**
 * El paso siguiente en un botón (fase 10 UI/UX): «Marcar como publicable» cuando la comprobación está completa, y
 * «Marcar como publicado» cuando ya es publicable. Un candidato publicable pasa antes por «en preparación», que es lo
 * que pide la máquina de estados (ADR-001).
 */
export function PortfolioNextAction({
  id,
  stage,
  status,
  confidentialityComplete,
}: {
  id: string;
  stage: string;
  status: string;
  confidentialityComplete: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go(steps: { path: string; body: object }[]) {
    setBusy(true);
    setError(null);
    for (const s of steps) {
      const res = await patchJson(`/api/v1/portfolio-items/${id}/${s.path}`, s.body);
      if (res.error) {
        setBusy(false);
        setError(res.error.message);
        return;
      }
    }
    setBusy(false);
    router.refresh();
  }

  let button: { label: string; steps: { path: string; body: object }[] } | null = null;
  if ((stage === 'candidates' || stage === 'preparation') && confidentialityComplete) {
    button = { label: t('portfolio.markPublishable'), steps: [{ path: 'visibility', body: { visibility: 'PUBLISHABLE' } }] };
  } else if (stage === 'publishable') {
    button = {
      label: t('portfolio.markPublished'),
      steps: [
        ...(status === 'CANDIDATE' ? [{ path: 'status', body: { status: 'IN_PREPARATION' } }] : []),
        { path: 'status', body: { status: 'PUBLISHED' } },
      ],
    };
  }
  if (!button) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={buttonCls('primary')} disabled={busy} onClick={() => void go(button.steps)}>
        {button.label}
      </button>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </div>
  );
}
