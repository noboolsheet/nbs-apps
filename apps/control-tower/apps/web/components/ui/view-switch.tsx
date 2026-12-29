import Link from 'next/link';

/**
 * Selector de vista de una lista (plan UI/UX, fases 5–6): botones unidos, cada uno un enlace (`?view=`), así que la
 * vista se puede enlazar y sobrevive a la recarga. El activo lleva `aria-current`.
 */
export function ViewSwitch({
  label,
  active,
  views,
}: {
  label: string;
  active: string;
  views: { key: string; label: string; href: string }[];
}) {
  return (
    <span className="inline-flex overflow-hidden rounded-lg border border-line text-sm" role="group" aria-label={label}>
      {views.map((v) => (
        <Link
          key={v.key}
          href={v.href}
          aria-current={v.key === active ? 'page' : undefined}
          className={`px-2.5 py-1 ${v.key === active ? 'bg-surface-muted font-medium text-fg' : 'text-fg-muted hover:bg-surface-muted'}`}
        >
          {v.label}
        </Link>
      ))}
    </span>
  );
}
