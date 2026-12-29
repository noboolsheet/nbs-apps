import { Globe, ShieldCheck } from 'lucide-react';
import { t } from '@/lib/i18n';

/**
 * «Publicable» frente a «Publicado» (fase 10 UI/UX): dos insignias distintas, con icono y texto, porque son dos cosas
 * distintas —un permiso y un hecho—. Lo demás no lleva insignia: su etapa ya la dice la vista.
 */
export function PortfolioStageBadge({ stage }: { stage: string }) {
  if (stage === 'published') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-fg">
        <Globe aria-hidden className="size-3" />
        {t('portfolio.badgePublished')}
      </span>
    );
  }
  if (stage === 'publishable') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-success-soft-fg">
        <ShieldCheck aria-hidden className="size-3" />
        {t('portfolio.badgePublishable')}
      </span>
    );
  }
  return null;
}
