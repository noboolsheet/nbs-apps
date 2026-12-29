import { BookOpen, FlaskConical, FolderKanban, LayoutTemplate, MonitorPlay, Package, type LucideIcon } from 'lucide-react';

const TYPE_ICON: Record<string, LucideIcon> = {
  Project: FolderKanban,
  CaseStudy: BookOpen,
  Demo: MonitorPlay,
  Template: LayoutTemplate,
  Product: Package,
  Experiment: FlaskConical,
};

/**
 * Portada de un elemento del portafolio (fase 10 UI/UX), 16:9. Con imagen, la imagen; sin ella, un hueco con el icono
 * de su tipo, para que la galería se lea igual tenga o no tenga fotos. La imagen es decorativa: el nombre va debajo.
 */
export function PortfolioCover({ image, type, className = '' }: { image: string | null; type: string; className?: string }) {
  const Icon = TYPE_ICON[type] ?? FolderKanban;
  return (
    <div className={`relative aspect-video w-full overflow-hidden bg-surface-muted ${className}`}>
      {image ? (
        <img src={image} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-fg-subtle">
          <Icon aria-hidden className="size-10" strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}
