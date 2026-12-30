import { z } from 'zod';

/**
 * Ruta **interna** de la app: empieza por una sola barra. Así un favorito no puede llevar fuera de Control Tower
 * (`//otro.sitio`, `https://…`). Lo mismo lo comprueba un CHECK en la tabla.
 */
const internalPath = z
  .string()
  .trim()
  .max(300)
  // Sin barras invertidas (F-50): el navegador lee `/\otro.sitio` como `//otro.sitio`, que sale de Control Tower.
  .regex(/^\/(?![/\\])[^\s\\]*$/, 'La ruta tiene que ser una página de Control Tower.');

export const createFavoriteSchema = z.object({
  path: internalPath,
  label: z.string().trim().min(1).max(200),
});

export const reorderFavoritesSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
});
