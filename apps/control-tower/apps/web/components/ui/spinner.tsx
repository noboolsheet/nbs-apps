import { LoaderCircle } from 'lucide-react';

/**
 * Indicador de «esto está en marcha», para acciones que no terminan al instante (un sync encolado que ejecuta el
 * worker). Es el `LoaderCircle` de Lucide con `animate-spin`, no un glifo de texto: un carácter girando cambia de tamaño entre fuentes y
 * se ve torcido.
 *
 * `aria-hidden` porque quien lo acompaña siempre pone el texto («Sincronizando…»): sin eso, un lector de pantalla
 * anunciaría un elemento decorativo y no el estado.
 */
export function Spinner({ className = '' }: { className?: string }) {
  return <LoaderCircle aria-hidden className={`h-3.5 w-3.5 animate-spin ${className}`} />;
}
