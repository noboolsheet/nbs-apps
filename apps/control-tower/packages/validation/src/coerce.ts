import { z } from 'zod';

/**
 * Fechas y números que llegan como texto (formularios, panel) **sin** los dos atajos peligrosos de `z.coerce`:
 * `null` → 1970-01-01 / 0 y `""` → 0. El panel manda `null` al vaciar un campo, y en un campo `.optional()` (que no
 * admite `null`) eso se colaba como fecha de 1970 o importe 0: una factura desaparecía de su año (F-49 #1).
 * Con estos, `null` o `""` son un error de validación; donde vaciar sí está permitido, el esquema dice `.nullish()`
 * y el `null` pasa tal cual, sin llegar a convertirse.
 */
const filled = z.union([z.string().trim().min(1), z.number(), z.date()]);

// El año acotado: `<input type=date>` deja teclear `20255-01-01`, `Date` lo acepta y Postgres lo rechazaba con un 500.
export const dateInput = () =>
  filled.pipe(
    z.coerce.date().refine((d) => d.getUTCFullYear() >= 1900 && d.getUTCFullYear() <= 9999, {
      message: 'Fecha fuera de rango',
    }),
  );

export function numberInput<T extends z.ZodTypeAny>(inner: T) {
  return z.union([z.string().trim().min(1), z.number()]).pipe(inner);
}

/**
 * Año de un parámetro de URL (`?year=`), o `undefined` si no es un año razonable (F-50 #11). `Number.isInteger(1e10)`
 * es cierto, y un año así revienta `Date` en la consulta con un 500. El mismo rango que usa la página de MariFer.
 */
export function parseYearParam(raw: string | null | undefined): number | undefined {
  const y = Number(raw);
  return raw && Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : undefined;
}
