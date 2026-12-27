'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { GO_TARGETS, interpretKey, isTypingTarget } from '@/lib/shortcuts';
import { t } from '@/lib/i18n';
import { OPEN_SEARCH_EVENT } from './global-search';
import { OPEN_CREATE_EVENT } from './create-menu';

/**
 * Atajos de teclado globales (plan UI/UX, fase 2), montados una vez en el shell. La lógica de qué hace cada tecla
 * está en `lib/shortcuts.ts`; aquí sólo se escucha y se ejecuta. `?` abre esta ayuda.
 */
export function Shortcuts() {
  const router = useRouter();
  const [help, setHelp] = useState(false);
  const prefixAt = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (isTypingTarget(document.activeElement)) return;
      // Con un diálogo abierto (panel, paleta, confirmación) las teclas son suyas.
      if (document.querySelector('[aria-modal="true"]') && !help) return;
      const cmd = interpretKey(e.key, prefixAt.current, Date.now());
      prefixAt.current = cmd?.kind === 'pending' ? Date.now() : null;
      if (!cmd || cmd.kind === 'pending') return;
      e.preventDefault();
      if (cmd.kind === 'help') setHelp((v) => !v);
      else if (cmd.kind === 'search') window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
      else if (cmd.kind === 'create') window.dispatchEvent(new Event(OPEN_CREATE_EVENT));
      else if (cmd.kind === 'go') router.push(cmd.href);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, help]);

  useEffect(() => {
    if (help) closeRef.current?.focus();
  }, [help]);

  if (!help) return null;
  const rows: [string, string][] = [
    ['⌘K', t('shortcuts.palette')],
    ['/', t('shortcuts.search')],
    ['N', t('shortcuts.create')],
    ...Object.entries(GO_TARGETS).map(
      ([k, v]) =>
        [`G ${k.toUpperCase()}`, t('palette.goTo', { page: t(v.key) })] as [string, string],
    ),
    ['?', t('shortcuts.help')],
    ['Esc', t('shortcuts.close')],
  ];
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      onClick={() => setHelp(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape' || e.key === '?') {
            e.preventDefault();
            setHelp(false);
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-xl border border-line bg-surface-overlay p-5 shadow-xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="shortcuts-title" className="text-block font-semibold">
            {t('shortcuts.title')}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={() => setHelp(false)}
            aria-label={t('common.close')}
            className="rounded-lg p-1 text-fg-muted hover:bg-surface-muted hover:text-fg"
          >
            <X size={16} aria-hidden />
          </button>
        </div>
        <dl className="flex flex-col gap-1.5 text-sm">
          {rows.map(([k, label]) => (
            <div key={k} className="flex items-center justify-between gap-4">
              <dt className="text-fg-muted">{label}</dt>
              <dd>
                <kbd className="rounded border border-line-strong bg-surface-muted px-1.5 py-0.5 font-mono text-xs">
                  {k}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-fg-subtle">{t('shortcuts.note')}</p>
      </div>
    </div>
  );
}
