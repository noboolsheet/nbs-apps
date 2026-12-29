'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Drawer } from '@/components/ui/drawer';
import { DescriptionList, type DLItem } from '@/components/ui/description-list';
import { StatusBadge } from '@/components/ui/status-badge';
import { AutomationActions } from '@/components/automation/automation-actions';
import { runSummary } from '@/lib/system-health';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/i18n/format';

/**
 * Panel lateral (solo lectura, sin ficha) de una automatización. Montado una vez en el AppShell y controlado por
 * `?auto=<key>`. Muestra todos los detalles del catálogo + estado + última ejecución y, al pie, los botones de acción:
 * Activar/Desactivar (si es `toggleable`) y «Ejecutar ahora» (si es `runnable`). El núcleo del motor sale como solo lectura.
 */

interface AutomationDetail {
  key: string;
  title: string;
  kind: 'core' | 'event' | 'sync' | 'sweep';
  description: string;
  frequencyLabel: string;
  triggerLabel: string;
  scope: 'org' | 'global';
  toggleable: boolean;
  runnable: boolean;
  provider?: string;
  requirements: string[];
  pauseEffect: string;
  notes?: string;
  status: string; // 'CORE' | 'ACTIVE' | 'PAUSED'
  lastRunAt: string | null;
  lastRunStatus: string | null;
  lastRunResult: Record<string, unknown> | null;
}

const KIND_LABEL: Record<AutomationDetail['kind'], string> = {
  core: t('automation.classCore'),
  event: t('automation.classEvent'),
  sync: t('automation.classSync'),
  sweep: t('automation.classSweep'),
};

function fmtDate(v: string | null): string {
  if (!v) return '';
  const d = new Date(v);
  return isNaN(d.getTime()) ? v : formatDateTime(d);
}

export function AutomationPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const spStr = sp.toString();
  const key = sp.get('auto');

  const [detail, setDetail] = useState<AutomationDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);

  const close = useCallback(() => {
    const p = new URLSearchParams(spStr);
    p.delete('auto');
    const qs = p.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }); // cerrar tampoco debe mover la página
  }, [router, pathname, spStr]);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/v1/automations/${key}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) setDetail((json.data as AutomationDetail | undefined) ?? null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [key, reload]);

  if (!key) return null;

  const title = detail ? detail.title : t('automation.panelFallbackTitle');
  const items: DLItem[] = detail
    ? [
        { label: t('field.status'), value: <StatusBadge status={detail.status} /> },
        { label: t('field.kind'), value: KIND_LABEL[detail.kind] },
        { label: t('automation.panelWhat'), value: detail.description },
        { label: t('automation.panelFrequency'), value: detail.frequencyLabel },
        { label: t('automation.panelTrigger'), value: detail.triggerLabel },
        { label: t('automation.panelScope'), value: detail.scope === 'org' ? t('automation.scopeOrg') : t('automation.scopeGlobal') },
        {
          label: t('automation.panelRequirements'),
          value: (
            <ul className="list-disc pl-4">
              {detail.requirements.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          ),
        },
        { label: t('automation.panelPauseEffect'), value: detail.pauseEffect },
        // «Última ejecución» para los syncs **y los barridos** (E-8, 2026-09-27): antes los barridos no decían nada
        // aquí, ni aunque hubieran archivado o borrado datos esa mañana. En los barridos se añade QUÉ hizo.
        ...(detail.kind === 'sync' || detail.kind === 'sweep'
          ? [
              {
                label: t('automation.panelLastRun'),
                value: detail.lastRunAt
                  ? `${fmtDate(detail.lastRunAt)}${detail.lastRunStatus ? ` · ${enumLabel(detail.lastRunStatus)}` : ''}${
                      detail.lastRunResult ? ` · ${runSummary(detail.lastRunResult)}` : ''
                    }`
                  : t('automation.panelNeverRun'),
              } as DLItem,
            ]
          : []),
        ...(detail.notes ? [{ label: t('field.notes'), value: detail.notes } as DLItem] : []),
        ...(detail.kind === 'sync'
          ? [
              {
                label: t('automation.panelIntegration'),
                value: (
                  <Link href="/automation/integrations" className="text-link underline underline-offset-2">
                    {t('automation.panelIntegrationsLink')}
                  </Link>
                ),
              } as DLItem,
            ]
          : []),
      ]
    : [];

  return (
    <Drawer title={title} onClose={close}>
      {loading || !detail ? (
        <p className="text-sm text-fg-muted">{t('common.loading')}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <DescriptionList items={items} />

          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <AutomationActions
              automationKey={detail.key}
              status={detail.status}
              toggleable={detail.toggleable}
              runnable={detail.runnable}
              onDone={() => setReload((n) => n + 1)}
            />
            {/* Fase 9 UI/UX: la ficha enseña el historial completo de ejecuciones. */}
            <Link href={`/automation/list/${detail.key}`} className="text-sm text-link underline-offset-2 hover:underline">
              {t('automation.openHistory')}
            </Link>
          </div>
        </div>
      )}
    </Drawer>
  );
}
