import Link from 'next/link';
import type { ProjectWithDerived } from '@ct/application';
import { StatusBadge } from '@/components/ui/status-badge';
import { HealthBadge } from '@/components/ui/health-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { RecordLink } from '@/components/ui/record-link';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

/**
 * Tarjeta de una colaboración (Inicio, y las vistas Tarjetas y Tablero de Colaboraciones): nombre, cliente ·
 * servicio, punto actual y próxima acción. Si no tiene próxima acción, «＋ Definir próxima acción» abre el panel con
 * el cursor en ese campo: dos gestos, pulsar y escribir (criterio de la fase 5 del plan UI/UX).
 *
 * `showStatus`: en el tablero la columna ya dice el estado, así que no se repite.
 */
export function CollabCard({
  p,
  today,
  showStatus = true,
}: {
  p: ProjectWithDerived;
  today: string;
  showStatus?: boolean;
}) {
  const late = p.nextActionDate != null && p.nextActionDate < today;
  const who = [p.personal ? t('projects.personal') : (p.clientName ?? p.contactName), p.serviceName]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="flex h-full flex-col gap-1.5 rounded-lg border bg-surface border-line px-3 py-2.5 text-sm">
      {/* El nombre parte en líneas en vez de cortarse: en el tablero las columnas son estrechas. */}
      <div className="flex items-start justify-between gap-2">
        <Link className="min-w-0 break-words font-medium underline-offset-2 hover:underline" href={`/projects/${p.id}`}>
          {p.name}
        </Link>
        <span className="flex shrink-0 items-center gap-2">
          {showStatus && p.status !== 'ACTIVE' && <StatusBadge status={p.status} />}
          {p.health === 'AT_RISK' && <HealthBadge health={p.health} />}
          {/* Sin tareas, «0 %» parecía «no ha avanzado»; en realidad es que no hay nada planificado. */}
          {p.taskTotal > 0 ? (
            <ProgressBar value={p.progress} />
          ) : (
            <span className="text-xs text-fg-subtle">{t('home.collabNoPlan')}</span>
          )}
        </span>
      </div>
      {who && <span className="text-xs text-fg-muted">{who}</span>}
      {p.statusSummary && (
        <p className="line-clamp-2 text-fg-muted">
          {p.statusSummary}
          {p.statusSummaryAt && <span className="text-xs text-fg-subtle"> · {formatDate(p.statusSummaryAt)}</span>}
        </p>
      )}
      {p.nextAction ? (
        <p className={late ? 'text-danger' : ''}>
          <span className="text-fg-muted">→ </span>
          {p.nextAction}
          {p.nextActionDate && (
            <span className={`text-xs ${late ? 'font-medium' : 'text-fg-subtle'}`}> · {formatDate(p.nextActionDate)}</span>
          )}
        </p>
      ) : (
        <RecordLink
          entity="project"
          id={p.id}
          focus="nextAction"
          className="self-start text-xs font-medium text-warning underline-offset-2 hover:underline"
        >
          {t('home.collabDefineNext')}
        </RecordLink>
      )}
    </div>
  );
}
