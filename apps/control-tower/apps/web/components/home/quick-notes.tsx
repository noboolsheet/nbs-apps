'use client';

import { useState } from 'react';
import { QUICK_NOTE_DESTINATIONS, type QuickNoteDestination } from '@ct/domain';
import { postJson, patchJson, deleteJson } from '@/lib/client';
import { fieldCls } from '@/components/ui/input';
import { btnPrimary, btnLink, btnLinkDanger } from '@/components/ui/button';
import { useFormAction } from '@/lib/use-form-action';
import { t } from '@/lib/i18n';
import { confirmDialog } from '@/components/ui/confirm-dialog';

export interface QuickNoteRow {
  id: string;
  body: string;
}

/**
 * **Bloc de notas rápidas** de la barra lateral (en Inicio hasta 2026-12-27) (M44, owner 2026-09-27): escribes la idea sin decidir nada, y cuando sepas qué
 * es, le das un **destino** (tarea, decisión, conocimiento o «por revisar») o la **descartas**. Al hacerlo la nota se
 * va del bloc: la idea vive en un solo sitio.
 *
 * Es el único bloque de Inicio que **escribe**: el resto de la vista es una proyección de solo lectura. Por eso vive
 * en un componente de cliente y refresca el servidor con `useFormAction` como el resto de los formularios.
 */
export function QuickNotes({ notes }: { notes: QuickNoteRow[] }) {
  const [draft, setDraft] = useState('');
  const { error, busy, run } = useFormAction();

  // Compacto y plegable como «Más usados»: vive en una columna de 14 rem. Abierto por defecto, que es para usarlo.
  return (
    <details open className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1 px-2 py-1.5 text-xs font-medium uppercase tracking-wide text-fg-subtle hover:text-fg-muted">
        <span aria-hidden className="transition-transform group-open:rotate-90">
          ›
        </span>
        {t('home.notesTitle')}
        {notes.length > 0 && (
          <span className="ml-auto tabular-nums normal-case">{notes.length}</span>
        )}
      </summary>
      <div className="mt-1 flex flex-col gap-2 px-1">
        <form
          className="flex flex-col gap-1.5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (draft.trim().length === 0) return;
            const ok = await run(() => postJson('/api/v1/quick-notes', { body: draft }));
            if (ok) setDraft('');
          }}
        >
          <textarea
            className={`${fieldCls} min-h-14 text-sm`}
            placeholder={t('home.notesPlaceholder')}
            aria-label={t('home.notesLabel')}
            data-quick-note-input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            // ⌘/Ctrl+Enter guarda sin soltar el teclado: es un bloc, se usa escribiendo.
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey))
                e.currentTarget.form?.requestSubmit();
            }}
          />
          {/* El botón sólo aparece cuando hay algo escrito: en la barra, un botón permanente es ruido. */}
          {draft.trim().length > 0 && (
            <div className="flex flex-col gap-1">
              <button type="submit" className={`${btnPrimary} self-start`} disabled={busy}>
                {t('home.notesAdd')}
              </button>
              <span className="text-xs text-fg-subtle">{t('home.notesHint')}</span>
            </div>
          )}
          {error && <span className="text-xs text-danger">{error}</span>}
        </form>

        {notes.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {notes.map((n) => (
              <QuickNote key={n.id} note={n} />
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

/** Una nota del bloc: su texto (editable al pulsar) y las dos salidas — destino o descarte. */
function QuickNote({ note }: { note: QuickNoteRow }) {
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(note.body);
  const { error, busy, run } = useFormAction();

  async function file(destination: QuickNoteDestination) {
    await run(() => postJson(`/api/v1/quick-notes/${note.id}/file`, { destination }));
  }

  return (
    <li className="flex flex-col gap-1.5 rounded-md border border-line px-2 py-1.5 text-sm">
      {editing ? (
        <textarea
          className={`${fieldCls} min-h-14 text-sm`}
          value={body}
          aria-label={t('home.notesEdit')}
          autoFocus
          onChange={(e) => setBody(e.target.value)}
          onBlur={async () => {
            setEditing(false);
            if (body.trim().length > 0 && body !== note.body) {
              await run(() => patchJson(`/api/v1/quick-notes/${note.id}`, { body }));
            } else {
              setBody(note.body);
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="whitespace-pre-wrap break-words text-left"
          onClick={() => setEditing(true)}
        >
          {note.body}
        </button>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
        <span className="w-full text-fg-subtle">{t('home.notesFileAs')}</span>
        {QUICK_NOTE_DESTINATIONS.map((dest) => (
          <button
            key={dest}
            type="button"
            className={btnLink}
            disabled={busy}
            onClick={() => void file(dest)}
          >
            {t(`entity.${dest}`)}
          </button>
        ))}
        <button
          type="button"
          className={btnLinkDanger}
          disabled={busy}
          onClick={async () => {
            if (!(await confirmDialog({ title: t('home.notesConfirmDiscard'), confirmLabel: t('home.notesDiscard'), danger: true })))
              return;
            await run(() => deleteJson(`/api/v1/quick-notes/${note.id}`));
          }}
        >
          {t('home.notesDiscard')}
        </button>
        {error && <span className="text-xs text-danger">{error}</span>}
      </div>
    </li>
  );
}
