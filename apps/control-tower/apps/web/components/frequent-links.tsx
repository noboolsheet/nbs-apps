'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import {
  readFrequent as read,
  registerVisit,
  relabel,
  writeFrequent as write,
} from '@/lib/frequent';
import { isNavSection, staticTitle } from '@/lib/nav';

/**
 * Registro de visitas: anota las páginas **profundas** que visitas (la ficha de un proyecto, una lista concreta…) para
 * los **Recientes** de la paleta ⌘K. La lógica de puntuación vive en `lib/frequent.ts`.
 *
 * ⚑ **No pinta nada desde el 2026-12-29.** Era la lista «Más usados» / «Recientes» de la barra lateral; la owner la
 * quitó al llegar los Favoritos (lo que se quiere tener siempre, se fija). El registro se queda porque la paleta lo lee.
 *
 * Vive en `localStorage`, no en la base de datos: es una preferencia de navegación de ESTE navegador, no un dato de
 * negocio — y evita escribir en Postgres en cada clic. Se pierde al cambiar de equipo, que para esto es aceptable.
 *
 * ⚑ **Cómo se consigue la etiqueta, que es donde estaba el fallo (2026-09-27).** El nombre se toma del `<h1>` de la
 * página visitada (así sale «Web corporativa Acme» y no `/projects/<uuid>`). Antes se leía a ciegas **600 ms después**
 * de cambiar la ruta; como todas las páginas son `force-dynamic` y algunas tardan segundos, a esa altura el DOM
 * **seguía mostrando la página anterior** (Next mantiene la UI vieja hasta que llega el payload) y se guardaba la
 * ruta nueva con el **título de la página anterior**. De ahí los nombres que no correspondían con su destino.
 *
 * ⚑ **Y aun así fallaba (F-44, 2026-12-27):** salían tres «Inicio» que llevaban a Integraciones, Automatizaciones y
 * Biblioteca. Desde entonces **las páginas fijas no leen el DOM**: su nombre sale de `lib/nav.ts` (`staticTitle`), y
 * se calcula al pintar, así que no se guarda ni puede quedarse viejo. El `<h1>` sólo se lee en las fichas con id.
 * Cada acceso enseña además su sección («Integraciones · Sistema»). La clave pasó a `v2` para olvidar las etiquetas
 * que guardó la versión con el fallo.
 *
 * En las fichas: se recuerda el `<h1>` que había ANTES de navegar y sólo se acepta un `<h1>` **distinto** (o el primero, si
 * venimos de una carga en frío). Se observa el DOM hasta 8 s y, si la etiqueta buena llega tarde, se **corrige** la
 * entrada sin contar otra visita. La visita se cuenta a los 1,5 s de permanencia: pasar de largo por una página no
 * la convierte en «más usada».
 */
/** Permanencia mínima para contar la visita. Pasar de largo no cuenta. */
const DWELL_MS = 1500;
/** Cuánto se espera a que la página pinte su `<h1>` antes de rendirse y quedarse con la ruta. */
const LABEL_WAIT_MS = 8000;

function currentHeading(): string | null {
  return document.querySelector('main h1')?.textContent?.trim() || null;
}

export function VisitTracker() {
  const pathname = usePathname();

  useEffect(() => {
    // En una sección del menú no se cuenta nada: ya está a un clic.
    if (!pathname || isNavSection(pathname)) return;

    // Página fija: el nombre sale del mapa de navegación y no hace falta mirar el DOM.
    const fixed = staticTitle(pathname);
    if (fixed) {
      const countId = window.setTimeout(() => {
        write(registerVisit(read(), pathname, fixed, Date.now()));
      }, DWELL_MS);
      return () => window.clearTimeout(countId);
    }

    // El `<h1>` que hay ANTES de que pinte la página nueva. Cualquier `<h1>` igual a éste es el de la página vieja.
    const previous = currentHeading();
    let label: string | null = null;
    let counted = false;

    const accept = (heading: string | null) => {
      if (!heading || heading === previous) return false;
      label = heading;
      return true;
    };
    accept(currentHeading()); // carga en frío: si ya está pintada, se coge directamente

    const observer = new MutationObserver(() => {
      if (!accept(currentHeading())) return;
      observer.disconnect();
      // Si la visita ya se contó con una etiqueta provisional, se corrige ahora sin sumar otra.
      if (counted && label) {
        write(relabel(read(), pathname, label));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    const countId = window.setTimeout(() => {
      counted = true;
      write(registerVisit(read(), pathname, label ?? pathname, Date.now()));
    }, DWELL_MS);

    const giveUpId = window.setTimeout(() => observer.disconnect(), LABEL_WAIT_MS);

    return () => {
      window.clearTimeout(countId);
      window.clearTimeout(giveUpId);
      observer.disconnect();
    };
  }, [pathname]);

  return null;
}
