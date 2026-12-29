'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { patchJson, postJson } from '@/lib/client';
import { buttonCls } from '@/components/ui/button';
import { t } from '@/lib/i18n';

/**
 * Activar/Desactivar y «Ejecutar ahora» de una automatización. Lo usan el panel lateral (`?auto=`) y su ficha
 * (`/automation/list/[key]`, fase 9 UI/UX). El núcleo del motor no se toca: sale un aviso de sólo lectura.
 */
export function AutomationActions({
  automationKey,
  status,
  toggleable,
  runnable,
  onDone,
}: {
  automationKey: string;
  status: string;
  toggleable: boolean;
  runnable: boolean;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  function done() {
    onDone?.();
    router.refresh();
  }

  async function toggle() {
    setBusy(true);
    setMsg(null);
    const res = await patchJson(`/api/v1/automations/${automationKey}`, { status: status === 'PAUSED' ? 'ACTIVE' : 'PAUSED' });
    setBusy(false);
    if (res.error) setMsg(res.error.message);
    else done();
  }

  async function runNow() {
    setBusy(true);
    setMsg(null);
    const res = await postJson<Record<string, unknown>>(`/api/v1/automations/${automationKey}/run`, {});
    setBusy(false);
    if (res.error) return setMsg(res.error.message);
    const d = res.data ?? {};
    if (d.kind === 'sync') setMsg(`${t('automation.syncQueued')} ✓`);
    else if (d.skipped) setMsg(t('automation.runNothingToDo', { reason: String(d.reason ?? '') }));
    else if (typeof d.deleted === 'number') setMsg(t('automation.runDeleted', { n: d.deleted }));
    else if (typeof d.archived === 'number') setMsg(t('automation.runArchived', { n: d.archived }));
    else setMsg(t('automation.runDone'));
    done();
  }

  if (!toggleable) {
    return <p className="rounded border border-line bg-surface-muted px-3 py-2 text-xs text-fg-muted">{t('automation.panelCoreNotice')}</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void toggle()}
          className={buttonCls(status === 'PAUSED' ? 'primary' : 'secondary')}
        >
          {status === 'PAUSED' ? t('automation.activate') : t('automation.deactivate')}
        </button>
        {runnable && (
          <button type="button" disabled={busy} onClick={() => void runNow()} className={buttonCls('secondary')}>
            {t('automation.runNow')}
          </button>
        )}
      </div>
      {msg && (
        <span role="status" className="text-xs text-fg-muted">
          {msg}
        </span>
      )}
    </div>
  );
}
