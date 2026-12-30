import guideMd from '@/content/user-guide.md';
import { Markdown } from '@/components/markdown';
import { markdownOutline } from '@/lib/markdown-outline';
import { t } from '@/lib/i18n';

export const metadata = { title: t('settings.guideTitleLong') };

/**
 * Guía de uso, legible desde la propia app (Settings › Guía). El contenido canónico vive en
 * `apps/web/content/user-guide.md` (también consultable en el repo) y se inlinea en el bundle
 * vía la regla `asset/source` de next.config.mjs — misma fuente para el repo y para la app.
 *
 * Con **índice** (owner 2026-12-30): los `##` y `###` de la guía, enlazados a su encabezado. En pantalla ancha va
 * fijo a la izquierda; en estrecha, encima del texto.
 */
export default function GuidePage() {
  const { items } = markdownOutline(guideMd);
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[15rem_minmax(0,48rem)] lg:items-start lg:gap-8">
      <nav
        aria-label={t('settings.guideIndex')}
        className="rounded-lg border border-line bg-surface p-3 text-sm lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto"
      >
        <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-subtle">{t('settings.guideIndex')}</h2>
        <ol className="flex flex-col gap-0.5">
          {items.map((it) => (
            <li key={it.id} className={it.level === 3 ? 'pl-3' : 'mt-1 first:mt-0'}>
              <a
                href={`#${it.id}`}
                className={`block rounded px-1.5 py-0.5 hover:bg-surface-muted hover:text-fg ${
                  it.level === 2 ? 'font-medium text-fg' : 'text-fg-muted'
                }`}
              >
                {it.text}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <article className="min-w-0">
        <Markdown source={guideMd} />
      </article>
    </div>
  );
}
