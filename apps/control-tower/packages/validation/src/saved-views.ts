import { z } from 'zod';

/** Identificador de la tabla (ruta + cabeceras): lo calcula la vista, aquí sólo se acota. */
const viewKey = z.string().trim().min(1).max(500);

export const listSavedViewsSchema = z.object({ viewKey });

/**
 * Vista guardada (M52). `state` lo interpreta la tabla y aquí no se valida su forma —cambia con la tabla, y una
 * vista vieja con una clave que ya no existe simplemente la ignora—, sólo su tamaño.
 */
export const saveViewSchema = z.object({
  viewKey,
  name: z.string().trim().min(1).max(100),
  state: z
    .record(z.string(), z.unknown())
    .refine((s) => JSON.stringify(s).length <= 20_000, 'La vista es demasiado grande.'),
});
