'use client';

import { useState } from 'react';
import { postJson } from '@/lib/client';
import { fieldCls } from '@/components/ui/input';
import { btnPrimary } from '@/components/ui/button';
import { RecordLink } from '@/components/ui/record-link';
import { useFormAction } from '@/lib/use-form-action';
import { t } from '@/lib/i18n';

/** Una captura de la Bandeja todavía sin procesar, tal como la enseña la barra lateral. */
export interface QuickNoteRow {
  id: string;
  body: string;
}

/**
 * **Notas rápidas** de la barra lateral. Desde el 2026-12-30 (owner) **escriben en la Bandeja** (`knowledge_inbox`,
 * fuente `MANUAL`), igual que el formulario de captura de Conocimiento: una idea vive en un solo sitio y se procesa
 * allí (a la Biblioteca, o se descarta). Debajo salen las capturas sin procesar, que abren su panel.
 *
 * Antes tenían su propia tabla (`quick_notes`, M44) con destinos propios; queda en la base y en la API, sin uso.
 */
export function QuickNotes({ notes, pending }: { notes: QuickNoteRow[]; pending: number }) {
  const [draft, setDraft] = useState('');
  const { error, busy, run } = useFormAction();

  return (
    <details open className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1 px-2 py-1.5 text-xs font-medium uppercase tracking-wide text-fg-subtle hover:text-fg-muted">
        <span aria-hidden className="transition-transform group-open:rotate-90">
          ›
        </span>
        {t('home.notesTitle')}
        {pending > 0 && <span className="ml-auto tabular-nums normal-case">{pending}</span>}
      </summary>
      <div className="mt-1 flex flex-col gap-2 px-1">
        <form
          className="flex flex-col gap-1.5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (draft.trim().length === 0) return;
            const ok = await run(() =>
              postJson('/api/v1/knowledge-inbox', { rawContent: draft, sourceType: 'MANUAL' }),
            );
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
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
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
          <ul className="flex flex-col gap-1">
            {notes.map((n) => (
              <li key={n.id}>
                <RecordLink
                  entity="knowledge_inbox"
                  id={n.id}
                  className="line-clamp-2 block rounded-md border border-line px-2 py-1.5 text-sm hover:bg-surface-muted"
                >
                  {n.body}
                </RecordLink>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
