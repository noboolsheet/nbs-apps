'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getJson, postJson } from '@/lib/client';
import { buttonCls, btnSecondary } from '@/components/ui/button';
import { t } from '@/lib/i18n';

/**
 * «Purgar ahora» de la **Zona de peligro** de Ajustes: ejecuta AHORA el barrido de una política de retención (el
 * worker lo hace solo; esto es el atajo manual).
 *
 * ⚑ **En dos pasos (F-44, 2026-12-27).** Antes el botón estaba junto a cada política y borraba **al primer clic, sin
 * confirmar nada**. Ahora el primer clic pide el recuento (`GET` del mismo endpoint, que no borra) y enseña qué se
 * va a borrar, cuántos registros, que no se puede deshacer y qué pasa después. Sólo el segundo botón, que repite el
 * número, borra. Si no hay política o no hay nada que borrar, se dice y no se ofrece seguir.
 */
function PurgeRow<T>({
  endpoint,
  title,
  describe,
  result,
}: {
  endpoint: string;
  title: string;
  /** Qué borra y qué consecuencias tiene, con el plazo de la política. */
  describe: (days: number) => string;
  /** Mensaje a mostrar con lo que devolvió el barrido. */
  result: (data: T & { retentionDays: number }) => string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ count: number; retentionDays: number } | null>(null);
  const [msg, setMsg] = useState<ReactNode>(null);

  async function ask() {
    setBusy(true);
    setMsg(null);
    const res = await getJson<{ count: number; retentionDays: number }>(endpoint);
    setBusy(false);
    if (res.error) return setMsg(<span className="text-danger">{res.error.message}</span>);
    const d = res.data!;
    if (d.retentionDays <= 0) return setMsg(t('settings.purgeNoPolicyYet'));
    if (d.count === 0) return setMsg(t('settings.purgeNothing'));
    setPending(d);
  }

  async function run() {
    setBusy(true);
    const res = await postJson<T & { retentionDays: number }>(endpoint, {});
    setBusy(false);
    setPending(null);
    if (res.error) return setMsg(<span className="text-danger">{res.error.message}</span>);
    setMsg(result(res.data!));
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-medium">{title}</span>
        {!pending && (
          <button
            type="button"
            onClick={() => void ask()}
            disabled={busy}
            className={`shrink-0 ${btnSecondary} text-danger`}
          >
            {busy ? t('settings.purgeCounting') : t('settings.purgeNowEllipsis')}
          </button>
        )}
      </div>
      {pending && (
        <div role="alert" className="flex flex-col gap-2 rounded border border-danger-border bg-danger-soft p-3 text-sm">
          <p className="text-danger-soft-fg">
            <strong>{t('settings.purgeWillDelete', { n: pending.count })}</strong> {describe(pending.retentionDays)}{' '}
            {t('settings.purgeIrreversible')}
          </p>
          <div className="flex gap-2">
            <button type="button" className={btnSecondary} onClick={() => setPending(null)} disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="button" className={buttonCls('danger')} onClick={() => void run()} disabled={busy}>
              {busy ? t('settings.purging') : t('settings.purgeConfirm', { n: pending.count })}
            </button>
          </div>
        </div>
      )}
      {msg && <span className="text-xs text-fg-muted">{msg}</span>}
    </div>
  );
}

/** Purga de tareas completadas (Fase 4). */
export function PurgeCompletedRow() {
  return (
    <PurgeRow<{ deleted: number; skippedParents: number; blocked: number }>
      endpoint="/api/v1/maintenance/purge-completed-tasks"
      title={t('settings.retentionCompletedTasks')}
      describe={(n) => t('settings.purgeCompletedDescribe', { n })}
      result={(d) =>
        t('settings.purgeDone', { n: String(d.deleted) }) +
        (d.skippedParents ? ` ${t('settings.purgeKeptParents', { n: String(d.skippedParents) })}` : '') +
        (d.blocked ? ` ${t('settings.purgeKeptReferenced', { n: String(d.blocked) })}` : '')
      }
    />
  );
}

/** Purga de ARCHIVADOS (borrado definitivo; deja rastro en `audit_logs`). */
export function PurgeArchivedRow() {
  return (
    <PurgeRow<{ deleted: number; skipped: number }>
      endpoint="/api/v1/maintenance/purge-archived"
      title={t('settings.retentionArchived')}
      describe={(n) => t('settings.purgeArchivedDescribe', { n })}
      result={(d) =>
        t('settings.purgeDone', { n: String(d.deleted) }) +
        (d.skipped ? ` ${t('settings.purgeKeptReferenced', { n: String(d.skipped) })}` : '')
      }
    />
  );
}

/** Purga de la cola «Por revisar» (lo ya revisado o descartado). */
export function PurgeReviewedRow() {
  return (
    <PurgeRow<{ deleted: number; skipped: number }>
      endpoint="/api/v1/maintenance/purge-reviewed"
      title={t('settings.retentionReviewItems')}
      describe={(n) => t('settings.purgeReviewedDescribe', { n })}
      result={(d) =>
        t('settings.purgeDone', { n: String(d.deleted) }) +
        (d.skipped ? ` ${t('settings.purgeKeptNotion', { n: String(d.skipped) })}` : '')
      }
    />
  );
}
