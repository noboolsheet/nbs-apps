import { redirect } from 'next/navigation';

/**
 * **Contactos ya no es una sección** (owner 2026-12-30): los contactos se ven en la ficha de su cliente y se abren en
 * Twenty, que es su dueño (ADR-009). La ruta se queda para no romper enlaces ni favoritos guardados.
 */
export default function ContactsRedirect() {
  redirect('/crm/clients');
}
