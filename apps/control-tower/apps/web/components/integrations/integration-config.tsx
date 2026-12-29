'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  NOTION_DATABASE_KEYS,
  checkIntegrationConfiguration,
  extractDriveFolderId,
  extractNotionId,
} from '@ct/domain';
import { patchJson } from '@/lib/client';
import { buttonCls } from '@/components/ui/button';
import { fieldCls } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { t, type MessageKey } from '@/lib/i18n';

type Config = Record<string, unknown>;

/**
 * Configuración de una integración (fase 9 UI/UX). Antes era un JSON a mano; ahora es un campo por cosa que elegir
 * —la carpeta de Drive, una fila por base de datos de Notion— que acepta el **enlace** tal cual se copia del
 * navegador. El JSON sigue en «Configuración avanzada», comprobado con la misma regla que el servidor
 * (`checkIntegrationConfiguration`), y todo guardado se puede **deshacer** desde el aviso: vuelve la configuración
 * que había justo antes.
 */
export function IntegrationConfig({ id, provider, configuration }: { id: string; provider: string; configuration: unknown }) {
  const router = useRouter();
  const current: Config = configuration && typeof configuration === 'object' ? (configuration as Config) : {};
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: Config) {
    const problems = checkIntegrationConfiguration(provider, next);
    if (problems.length > 0) {
      setError(problems.join(' '));
      return false;
    }
    setBusy(true);
    setError(null);
    const previous = current;
    const res = await patchJson(`/api/v1/integrations/${id}`, { configuration: next });
    setBusy(false);
    if (res.error) {
      setError(res.error.message);
      return false;
    }
    router.refresh();
    toast({
      message: t('system.config.saved'),
      action: {
        label: t('common.undo'),
        onClick: () => {
          void patchJson(`/api/v1/integrations/${id}`, { configuration: previous }).then((r) => {
            if (!r.error) {
              toast({ message: t('system.config.restored') });
              router.refresh();
            }
          });
        },
      },
    });
    return true;
  }

  return (
    <details
      className="w-full"
      open={(provider === 'GDRIVE' && !current.folderId) || (provider === 'NOTION' && !current.databases)}
    >
      <summary className="cursor-pointer text-xs font-medium text-fg-muted">{t('system.config.title')}</summary>
      <div className="mt-3 flex flex-col gap-4">
        {provider === 'GDRIVE' && <DriveFolderField current={current} busy={busy} onSave={save} />}
        {provider === 'NOTION' && <NotionDatabasesField current={current} busy={busy} onSave={save} />}
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
        <AdvancedJson key={JSON.stringify(current)} current={current} busy={busy} onSave={save} onInvalid={setError} />
      </div>
    </details>
  );
}

type FieldProps = { current: Config; busy: boolean; onSave: (next: Config) => Promise<boolean> };

function DriveFolderField({ current, busy, onSave }: FieldProps) {
  const saved = typeof current.folderId === 'string' ? current.folderId : '';
  const [value, setValue] = useState(saved);
  const [invalid, setInvalid] = useState(false);
  const id = extractDriveFolderId(value);
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium" htmlFor="drive-folder">
        {t('system.config.driveFolder')}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="drive-folder"
          className={`${fieldCls} min-w-0 flex-1`}
          placeholder={t('system.config.drivePlaceholder')}
          value={value}
          aria-invalid={invalid}
          onChange={(e) => {
            setValue(e.target.value);
            setInvalid(false);
          }}
        />
        <button
          type="button"
          className={buttonCls('secondary', 'sm')}
          disabled={busy || value.trim() === saved}
          onClick={async () => {
            if (value.trim() && !id) return setInvalid(true);
            const next = { ...current };
            if (id) next.folderId = id;
            else delete next.folderId;
            if (await onSave(next)) setValue(id ?? '');
          }}
        >
          {t('common.save')}
        </button>
      </div>
      {invalid && <span className="text-xs text-danger">{t('system.config.invalidDrive')}</span>}
      <span className="text-xs text-fg-subtle">{t('system.config.driveHint')}</span>
      {saved && (
        <a
          className="text-xs text-link underline-offset-2 hover:underline"
          href={`https://drive.google.com/drive/folders/${saved}`}
          target="_blank"
          rel="noreferrer"
        >
          {t('system.config.openFolder')}
        </a>
      )}
    </div>
  );
}

function NotionDatabasesField({ current, busy, onSave }: FieldProps) {
  const saved = (current.databases && typeof current.databases === 'object' ? current.databases : {}) as Record<string, string>;
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...saved }));
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const configured = NOTION_DATABASE_KEYS.filter((k) => saved[k]).length;

  const parsed = Object.fromEntries(
    NOTION_DATABASE_KEYS.map((k) => [k, values[k]?.trim() ? extractNotionId(values[k]!) : null]),
  ) as Record<string, string | null>;
  // Cambiado = lo escrito no es lo guardado. Se compara el texto, no el id ya extraído: si no, un valor inválido
  // (que se extrae a `null`) contaba como «vacío = sin cambios» y el botón se quedaba desactivado sin decir por qué.
  const dirty = NOTION_DATABASE_KEYS.some((k) => (values[k] ?? '').trim() !== (saved[k] ?? ''));

  async function submit() {
    const bad = new Set(NOTION_DATABASE_KEYS.filter((k) => values[k]?.trim() && !parsed[k]));
    setInvalid(bad);
    if (bad.size > 0) return;
    const databases: Record<string, string> = {};
    // Lo que no entiende la pantalla no se pierde: se conserva tal cual (lo comprueba el servidor).
    for (const [k, v] of Object.entries(saved)) if (!(NOTION_DATABASE_KEYS as readonly string[]).includes(k)) databases[k] = v;
    for (const k of NOTION_DATABASE_KEYS) if (parsed[k]) databases[k] = parsed[k]!;
    if (await onSave({ ...current, databases })) setValues({ ...databases });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-fg-muted">
        {t('system.config.configuredCount', { n: configured, total: NOTION_DATABASE_KEYS.length })} · {t('system.config.notionHint')}
      </p>
      <div className="grid gap-x-4 gap-y-2 sm:grid-cols-[10rem_1fr]">
        {NOTION_DATABASE_KEYS.map((k) => (
          <div key={k} className="contents">
            <label htmlFor={`notion-${k}`} className="self-center text-xs font-medium">
              {t(`system.notionDb.${k}` as MessageKey)}
            </label>
            <div className="flex flex-col">
              <input
                id={`notion-${k}`}
                className={`${fieldCls} font-mono !text-xs`}
                placeholder={t('system.config.notConfigured')}
                aria-invalid={invalid.has(k)}
                value={values[k] ?? ''}
                onChange={(e) => {
                  setValues((v) => ({ ...v, [k]: e.target.value }));
                  setInvalid((s) => {
                    const n = new Set(s);
                    n.delete(k);
                    return n;
                  });
                }}
              />
              {invalid.has(k) && <span className="text-xs text-danger">{t('system.config.invalidNotion')}</span>}
            </div>
          </div>
        ))}
      </div>
      <div>
        <button type="button" className={buttonCls('secondary', 'sm')} disabled={busy || !dirty} onClick={() => void submit()}>
          {t('common.save')}
        </button>
      </div>
    </div>
  );
}

function AdvancedJson({ current, busy, onSave, onInvalid }: FieldProps & { onInvalid: (msg: string) => void }) {
  const [value, setValue] = useState(() => JSON.stringify(current, null, 2));
  return (
    <details className="rounded-md border border-line px-3 py-2">
      <summary className="cursor-pointer text-xs text-fg-muted">{t('system.config.advanced')}</summary>
      <div className="mt-2 flex flex-col gap-2">
        <span className="text-xs text-fg-subtle">{t('system.config.advancedHint')}</span>
        <textarea
          aria-label={t('system.config.advanced')}
          className={`${fieldCls} w-full font-mono !text-xs`}
          rows={8}
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <div>
          <button
            type="button"
            className={buttonCls('secondary', 'sm')}
            disabled={busy}
            onClick={() => {
              let parsed: unknown;
              try {
                parsed = JSON.parse(value);
              } catch {
                return onInvalid(t('automation.configJsonInvalid'));
              }
              void onSave(parsed as Config);
            }}
          >
            {t('common.save')}
          </button>
        </div>
      </div>
    </details>
  );
}
