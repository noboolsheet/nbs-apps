'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { postJson, patchJson } from '@/lib/client';
import {
  RECORDS,
  createLabel,
  fieldGroup,
  FIELD_GROUPS,
  OPEN_GROUPS,
  type PanelField,
} from '@/lib/record-registry';
import { PROVIDER_LABEL } from '@ct/domain';
import { enumLabel } from '@/lib/labels';
import { TaskPanelActions } from '@/components/projects/forms';
import { InboxPanelActions, ReviewItemPanelActions } from '@/components/knowledge/forms';
import { fieldCls } from './input';
import { btnPrimary, btnSecondary, buttonCls } from './button';
import { SearchableSelect } from './searchable-select';
import { SourceBadge } from './source-badge';
import { ExternalSourceLink } from './external-source-link';
import { RecordHistory } from './record-history';
import { RecordNotes } from './record-notes';
import { toast } from './toast';
import { Switch } from './switch';
import { binaryStatus } from './status-tone';
import { t, tPlural, type MessageKey } from '@/lib/i18n';
import { formatDateTime } from '@/lib/i18n/format';

/**
 * Panel lateral (estilo Twenty) para crear/editar los metadatos de cualquier entidad registrada en
 * `record-registry.ts`. Montado una vez en el AppShell y controlado por el search-param `?rec=<entidad>:<id|new>`.
 * - Crear: panel vacío + botón "Crear" (POST de todos los campos) → pasa a edición del nuevo registro.
 * - Editar: carga el registro (GET) y **autoguarda cada campo** (PATCH, con endpoint por-campo si aplica).
 * Cierra con la X, `Escape` o el backdrop (quita el param). Las secciones internas siguen en la ficha completa.
 */
type Values = Record<string, string>;

const inputCls = `w-full disabled:opacity-50 ${fieldCls}`;

function toStr(v: unknown): string {
  return v == null ? '' : String(v);
}
/** Valor de un campo para el formulario: un `date` que llega como marca de tiempo (`paidAt`) se queda en el día. */
function fieldStr(f: PanelField, v: unknown): string {
  const s = toStr(v);
  if (f.type !== 'date') return s;
  // Una marca de tiempo (la fecha de pago) se lee en el día LOCAL (F-49 #20): recortar el ISO en UTC daba el día
  // anterior para un pago apuntado pasada la medianoche en Roma.
  if (s.length > 10) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
  }
  return s.slice(0, 10);
}
function coerce(f: PanelField, raw: string): unknown {
  if (f.type === 'number') return Number(raw);
  if (f.type === 'boolean') return raw === 'true';
  return raw;
}
function fmtDate(v: unknown): string {
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? toStr(v) : formatDateTime(d);
}

type Source = { provider: string; url: string | null };
/** Espejo del registro en un sistema externo (su página de Notion, típicamente), con URL para abrirlo. */
type Mirror = { provider: string; url: string };

export function RecordPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const spStr = sp.toString();
  const rec = sp.get('rec'); // "<entidad>:<id|new>"

  const [entity, rawId] = rec ? rec.split(':') : [undefined, undefined];
  const spec = entity ? RECORDS[entity] : undefined;
  const isNew = rawId === 'new';
  const id = isNew ? undefined : rawId;

  // Creación contextual desde la sección de un padre: ?rec=<e>:new&in=<ctxKey>:<parentId>
  const inParam = sp.get('in');
  const [ctxKey, parentId] = inParam ? inParam.split(':') : [undefined, undefined];
  const ctxCfg = isNew && spec && ctxKey ? spec.contextCreate?.[ctxKey] : undefined;

  // Valor inicial de un campo al crear: ?set=<campo>:<valor>. Lo pone la lista que ya está filtrada (Procesos
  // (SOP) → `knowledgeType:PROCESS`), para que lo que creas desde ahí nazca dentro del filtro que estás viendo.
  const setParam = sp.get('set');
  const presetIdx = setParam ? setParam.indexOf(':') : -1;
  const presetField = presetIdx > 0 ? setParam!.slice(0, presetIdx) : undefined;
  const presetValue = presetIdx > 0 ? setParam!.slice(presetIdx + 1) : undefined;

  const [values, setValues] = useState<Values>({});
  /** Error por campo, pintado debajo de él (fase 3): obligatorios vacíos, validación del servidor, fallo al guardar. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [raw, setRaw] = useState<Record<string, unknown> | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [mirrors, setMirrors] = useState<Mirror[]>([]);
  const [lockedMeta, setLockedMeta] = useState<{ locked: boolean; reason?: string }>({
    locked: false,
  });
  const [relOptions, setRelOptions] = useState<
    Record<string, { value: string; label: string; dep: string | null }[]>
  >({});
  const [suggestOptions, setSuggestOptions] = useState<Record<string, string[]>>({});
  const [derived, setDerived] = useState<Record<string, string>>({}); // valores solo-lectura heredados del padre
  const [loading, setLoading] = useState(false);
  const [busyField, setBusyField] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * Estado del autoguardado, en la CABECERA del panel (F-44, 2026-12-27). Antes sólo había un «los cambios se
   * guardan automáticamente» al final, debajo de todos los campos, y nada decía si un cambio concreto se había
   * guardado. `failed` guarda el último intento para «Reintentar» sin volver a escribirlo.
   */
  const [saveState, setSaveState] = useState<'idle' | 'editing' | 'saving' | 'saved' | 'error'>(
    'idle',
  );
  const [failed, setFailed] = useState<{ field: PanelField; value: string } | null>(null);

  // Cerrar/navegar preservando el resto de la query (p. ej. el filtro ?status= de la lista).
  const withoutRec = useCallback(() => {
    const p = new URLSearchParams(spStr);
    p.delete('rec');
    p.delete('focus');
    const qs = p.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [spStr, pathname]);
  const withRec = useCallback(
    (value: string) => {
      const p = new URLSearchParams(spStr);
      p.set('rec', value);
      return `${pathname}?${p.toString()}`;
    },
    [spStr, pathname],
  );
  // `scroll: false`: cerrar el panel no debe devolver la página al principio (se abrió sin moverla).
  const close = useCallback(
    () => router.push(withoutRec(), { scroll: false }),
    [router, withoutRec],
  );

  // Archivar desde el panel (`spec.archivable`): reversible, así que no pregunta; avisa con «Deshacer».
  async function archive() {
    if (!id || !spec) return;
    const body = { entityType: spec.auditEntity ?? spec.entity, ids: [id] };
    const res = await postJson('/api/v1/archive', body);
    if (res.error) {
      toast({ message: res.error.message, tone: 'error' });
      return;
    }
    close();
    router.refresh();
    toast({
      message: tPlural('table.archived', 1),
      action: {
        label: t('common.undo'),
        onClick: async () => {
          const back = await postJson('/api/v1/restore', body);
          if (back.error) toast({ message: back.error.message, tone: 'error' });
          router.refresh();
        },
      },
    });
  }

  useEffect(() => {
    if (!rec) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rec, close]);

  // `&focus=<campo>` (fase 4): el panel se abre con el foco en ese campo. Lo usa «＋ Definir próxima acción» de Inicio,
  // para que definirla sean dos gestos (pulsar y escribir) y no cuatro (pulsar, buscar el campo, pulsarlo, escribir).
  const focusField = sp.get('focus');
  useEffect(() => {
    if (!rec || !focusField || loading) return;
    const id = window.setTimeout(() => {
      asideRef.current
        ?.querySelector<HTMLElement>(`[data-field="${CSS.escape(focusField)}"] :is(input, textarea, select)`)
        ?.focus();
    }, 50);
    return () => window.clearTimeout(id);
  }, [rec, focusField, loading]);

  // Accesibilidad del diálogo: al abrir, guarda el foco previo y lo lleva al panel; al cerrar, lo restaura.
  const asideRef = useRef<HTMLElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!rec) return;
    restoreFocusRef.current = (document.activeElement as HTMLElement | null) ?? null;
    const id = window.setTimeout(() => asideRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(id);
      restoreFocusRef.current?.focus?.();
    };
  }, [rec]);

  // Focus-trap: mantiene el Tab dentro del panel mientras está abierto.
  function trapTab(e: React.KeyboardEvent) {
    if (e.key !== 'Tab' || !asideRef.current) return;
    const focusables = Array.from(
      asideRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => el.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  // Cargar el registro (edición) o vaciar (creación).
  useEffect(() => {
    if (!spec) return;
    setError(null);
    setSaveState('idle');
    setFailed(null);
    if (isNew || !id) {
      // Creación: precarga los valores por defecto declarados (p. ej. estado 'TODO' en una tarea nueva).
      const init: Values = {};
      for (const f of spec.fields) if (f.defaultValue != null) init[f.name] = f.defaultValue;
      // El preset de la URL gana al `defaultValue` del registro: es una intención explícita de quien abrió el panel.
      if (presetField && presetValue != null && spec.fields.some((f) => f.name === presetField)) {
        init[presetField] = presetValue;
      }
      setValues(init);
      setRaw(null);
      setSource(null);
      setMirrors([]);
      setLockedMeta({ locked: false });
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(spec.itemPath(id))
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        const record = (spec.pick ? spec.pick(json.data) : json.data) as
          Record<string, unknown> | undefined;
        const v: Values = {};
        for (const f of spec.fields) v[f.name] = fieldStr(f, record?.[f.name]);
        setValues(v);
        setRaw(record ?? null);
        setSource((json.meta?.source as Source | undefined) ?? null);
        setMirrors((json.meta?.mirrors as Mirror[] | undefined) ?? []);
        setLockedMeta({
          locked: json.meta?.readOnly === true,
          // La API manda un código (F-50 #20); el texto es de la interfaz.
          reason: json.meta?.readOnlyReason
            ? t(`panel.lock.${json.meta.readOnlyReason as string}` as MessageKey)
            : undefined,
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [spec, id, isNew, rec, presetField, presetValue]);

  // Archivado: sale de la propia fila (`archived_at`), que ya viene en el GET. No hace falta que cada endpoint
  // decida nada.
  const archived = !isNew && !!raw?.archivedAt;

  // Cargar opciones de los campos de relación (GET de lista existente).
  useEffect(() => {
    if (!spec) return;
    const sources = [
      ...new Set(spec.fields.filter((f) => f.relation).map((f) => f.relation!.source)),
    ];
    if (sources.length === 0) return;
    let cancelled = false;
    Promise.all(
      sources.map(async (src) => {
        const field = spec.fields.find((f) => f.relation?.source === src)!;
        const labelFields = field.relation!.labelFields;
        try {
          const json = (await (await fetch(src)).json()) as { data?: Record<string, unknown>[] };
          const dep = field.relation!.dependsOn;
          const opts = (json.data ?? []).map((row) => ({
            value: String(row.id),
            label:
              labelFields
                .map((k) => row[k])
                .filter(Boolean)
                .join(' ')
                .trim() || String(row.id),
            // Clave por la que se acota la lista (p. ej. el cliente al que pertenece el contacto).
            dep: dep ? (row[dep.rowKey] == null ? null : String(row[dep.rowKey])) : null,
          }));
          return [src, opts] as const;
        } catch {
          return [src, []] as const;
        }
      }),
    ).then((entries) => {
      if (!cancelled) setRelOptions(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [spec]);

  // Cargar sugerencias de campos de texto libre (datalist), p. ej. el sector.
  useEffect(() => {
    if (!spec) return;
    const sources = [...new Set(spec.fields.filter((f) => f.suggest).map((f) => f.suggest!))];
    if (sources.length === 0) return;
    let cancelled = false;
    Promise.all(
      sources.map(async (src) => {
        try {
          const json = (await (await fetch(src)).json()) as { data?: string[] };
          return [src, json.data ?? []] as const;
        } catch {
          return [src, []] as const;
        }
      }),
    ).then((entries) => {
      if (!cancelled) setSuggestOptions(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [spec]);

  // Valores DERIVADOS (solo lectura) del registro padre — p. ej. la oportunidad de la tarea desde el proyecto.
  // Se recalcula en vivo (GET del padre) al abrir/cambiar, así refleja siempre la oportunidad ACTUAL del proyecto.
  useEffect(() => {
    if (!spec) return;
    const derivedFields = spec.fields.filter((f) => f.derivedFrom);
    if (derivedFields.length === 0) return;
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const f of derivedFields) {
        const df = f.derivedFrom!;
        const parentSpec = RECORDS[df.entity];
        // id del padre: en creación contextual = parentId (si el contexto es esa entidad); en edición = FK propia.
        const parentIdVal = isNew
          ? ctxKey === df.entity
            ? parentId
            : undefined
          : toStr(raw?.[df.idField]) || undefined;
        if (parentIdVal && parentSpec) {
          try {
            const json = (await (await fetch(parentSpec.itemPath(parentIdVal))).json()) as {
              data?: unknown;
            };
            const parent = (parentSpec.pick ? parentSpec.pick(json.data) : json.data) as
              Record<string, unknown> | undefined;
            next[f.name] = toStr(parent?.[df.valueField]);
          } catch {
            next[f.name] = '';
          }
        } else {
          // Sin padre: cae al valor propio del registro (p. ej. una tarea de preventa con su propia oportunidad).
          next[f.name] = isNew ? '' : fieldStr(f, raw?.[f.name]);
        }
      }
      if (!cancelled) setDerived(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [spec, isNew, ctxKey, parentId, raw, rec]);

  if (!rec || !spec) return null;

  function setVal(name: string, value: string) {
    setValues((v) => ({ ...v, [name]: value }));
    if (!isNew) setSaveState('editing');
  }

  // ¿El campo está oculto según los valores actuales? (p. ej. proyecto personal oculta cliente/oportunidad/
  // servicio; tarea con proyecto/oportunidad/tarea-padre oculta "personal"). Se incluye la relación al padre
  // fijada por creación contextual, para que el predicado la vea aunque no esté en `values`.
  function isHidden(f: PanelField): boolean {
    if (!f.hidden) return false;
    const ev: Values = { ...values };
    if (ctxCfg && parentId) ev[ctxCfg.presetField] = parentId;
    return f.hidden(ev);
  }

  async function commitField(f: PanelField, value: string) {
    if (isNew || !id || f.readOnly || f.derivedFrom || f.context) return;
    // Dirty-check: si el valor no cambió respecto al cargado, no hacemos PATCH ni refresh (evita escrituras
    // redundantes al tabular por los campos sin editarlos).
    if (value === fieldStr(f, raw?.[f.name])) {
      // Se tocó el campo y se dejó como estaba: no hay nada pendiente de guardar.
      setSaveState((s) => (s === 'editing' ? 'idle' : s));
      return;
    }
    // Un obligatorio vaciado no se manda: avisa junto al campo (F-49 #1). Antes salía como `null` y, en fechas e
    // importes, el servidor lo convertía en 1970 / 0.
    if (f.required && value.trim() === '') {
      setFieldErrors((e) => ({ ...e, [f.name]: t('panel.fieldRequired') }));
      setSaveState('error');
      return;
    }
    setBusyField(f.name);
    setError(null);
    setSaveState('saving');
    const endpoint = f.commitPath ? f.commitPath(id) : spec!.itemPath(id);
    const key = f.commitKey ?? f.name;
    const res = await patchJson(endpoint, { [key]: value === '' ? null : coerce(f, value) });
    setBusyField(null);
    if (res.error) {
      // El error va junto al campo que falló; arriba sólo queda el estado («No se pudo guardar · Reintentar»).
      setFieldErrors((e) => ({
        ...e,
        [f.name]: friendlyFieldError(res.error!, key) ?? res.error!.message,
      }));
      setSaveState('error');
      setFailed({ field: f, value });
    } else {
      setSaveState('saved');
      setFailed(null);
      // Lo guardado pasa a ser la referencia del dirty-check: si no, volver al valor de antes (B → A) no se enviaba
      // y la base se quedaba con B.
      setRaw((r) => (r ? { ...r, [f.name]: value === '' ? null : value } : r));
      setFieldErrors((e) => {
        if (!(f.name in e)) return e;
        const next = { ...e };
        delete next[f.name];
        return next;
      });
      router.refresh();
    }
  }

  /** ¿Esta entidad se puede crear desde el panel? (a nivel de lista o dentro de su padre). */
  const canCreate = !!((ctxCfg?.createPath && parentId) || spec?.createPath);

  async function create() {
    const usingOverride = !!(ctxCfg?.createPath && parentId);
    const createPath = usingOverride ? ctxCfg!.createPath!(parentId!) : spec!.createPath;
    if (!createPath) return;
    // Obligatorios vacíos: se dicen junto a cada campo antes de mandar nada, y el foco va al primero.
    const missing = spec!.fields.filter(
      (f) =>
        f.required &&
        !(ctxCfg && f.name === ctxCfg.presetField) &&
        !f.derivedFrom &&
        !f.context &&
        !f.readOnly &&
        !isHidden(f) &&
        (values[f.name] ?? '').trim() === '',
    );
    if (missing.length > 0) {
      setFieldErrors(Object.fromEntries(missing.map((f) => [f.name, t('panel.fieldRequired')])));
      setError(t('panel.fixFields'));
      asideRef.current
        ?.querySelector<HTMLElement>(
          `[data-field="${missing[0]!.name}"] :is(input, textarea, select, button)`,
        )
        ?.focus();
      return;
    }
    setFieldErrors({});
    setCreating(true);
    setError(null);
    const payload: Record<string, unknown> = {};
    for (const f of spec!.fields) {
      if (ctxCfg && f.name === ctxCfg.presetField) continue; // lo fija el contexto (padre)
      if (f.derivedFrom || f.context) continue; // heredado/solo lectura → no se guarda en este registro
      if (isHidden(f)) continue; // oculto por otro campo (p. ej. proyecto personal) → no se envía
      const raw = values[f.name] ?? '';
      if (raw !== '') payload[f.name] = coerce(f, raw);
    }
    // Relación al padre: en rutas anidadas la impone el endpoint; en las raíz va en el body.
    if (ctxCfg && parentId && !usingOverride) payload[ctxCfg.presetField] = parentId;
    const res = await postJson<{ id: string }>(createPath, payload);
    setCreating(false);
    if (res.error) {
      // Validación del servidor: si dice qué campos, se marcan; el mensaje general queda abajo.
      const byField = serverFieldErrors(res.error);
      if (Object.keys(byField).length > 0) {
        setFieldErrors(byField);
        setError(t('panel.fixFields'));
      } else setError(res.error.message);
      return;
    }
    router.refresh();
    // Creación contextual (desde la sección de un padre): se vuelve al padre → cerrar el panel.
    // Creación normal (a nivel de lista): pasar a edición del nuevo registro (autoguardado por campo).
    const contextual = !!(ctxCfg && parentId);
    if (!contextual && res.data?.id)
      router.push(withRec(`${spec!.entity}:${res.data.id}`), { scroll: false });
    else close();
  }

  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-40 bg-black/20" onClick={close} />
      <aside
        ref={asideRef}
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? createLabel(spec.entity) : spec.label}
        tabIndex={-1}
        onKeyDown={trapTab}
        // 560 px (fase 3): con 448 los selectores de relación cortaban los nombres. En móvil, toda la pantalla.
        className="fixed right-0 top-0 z-50 flex h-full w-full flex-col border-l border-line bg-surface-overlay shadow-xl outline-none sm:max-w-[560px]"
      >
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="truncate text-sm font-semibold">
              {isNew ? createLabel(spec.entity) : spec.label}
            </h2>
            {!isNew && (
              <span role="status" aria-live="polite" className="shrink-0 text-xs">
                {saveState === 'error' ? (
                  <span className="text-danger">
                    {t('panel.saveError')}
                    {failed && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          className="underline underline-offset-2"
                          onClick={() => void commitField(failed.field, failed.value)}
                        >
                          {t('panel.retry')}
                        </button>
                      </>
                    )}
                  </span>
                ) : (
                  <span className={saveState === 'saved' ? 'text-success' : 'text-fg-subtle'}>
                    {t(
                      saveState === 'editing'
                        ? 'panel.saveEditing'
                        : saveState === 'saving'
                          ? 'panel.saveSaving'
                          : saveState === 'saved'
                            ? 'panel.saveSaved'
                            : 'panel.saveIdle',
                    )}
                  </span>
                )}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={t('common.close')}
            className={`${buttonCls('ghost', 'sm')} shrink-0`}
          >
            ✕
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <p className="text-sm text-fg-muted">{t('common.loading')}</p>
          ) : (
            <div className="flex flex-col gap-3">
              {lockedMeta.locked && (
                <div className="rounded border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning-soft-fg">
                  🔒 {lockedMeta.reason ?? t('panel.readOnly')}
                </div>
              )}
              {/* Archivado ⇒ congelado. Un archivado seguía siendo editable entrando por su URL (`?rec=`), que es
                  lo que hace la Actividad reciente: se podía cambiar algo que ya no aparece en ninguna lista. */}
              {archived && (
                <div className="rounded border border-line-strong bg-surface-muted px-3 py-2 text-xs text-fg-muted">
                  🗄️ {t('panel.archivedReadOnly')}
                </div>
              )}
              {(() => {
                // El campo `notes` (columna de texto) se solapa con el bloque «Notas» de abajo (E-15), y salía dos
                // veces (owner 2026-12-30): queda sólo el bloque. La columna se enseña si aún guarda algo, para no
                // esconder lo que se escribió ahí antes.
                const visible = spec.fields.filter(
                  (f) =>
                    !(ctxCfg && f.name === ctxCfg.presetField) &&
                    !isHidden(f) &&
                    !f.context &&
                    !(f.name === 'notes' && !raw?.notes),
                );
                const renderField = (f: PanelField) => {
                  // Bloqueo por procedencia: si el registro vino de un proveedor que posee este campo, es de solo lectura.
                  const ownedByProvider =
                    !isNew && !!source && !!f.ownedBy?.includes(source.provider);
                  const locked = !!f.readOnly || ownedByProvider || lockedMeta.locked || archived;
                  // Nota: los campos heredados (`derivedFrom`/`context`) se filtran arriba y se muestran en "Contexto".
                  return (
                    <div key={f.name} data-field={f.name} className="flex flex-col gap-1 text-sm">
                      <span className="text-fg-muted">
                        {f.label}
                        {f.required && !locked && (
                          <span className="ml-0.5 text-danger" title={t('panel.required')}>
                            *
                          </span>
                        )}
                        {ownedByProvider && <span className="ml-1 text-fg-subtle">🔒</span>}
                      </span>
                      <FieldControl
                        field={f}
                        value={values[f.name] ?? ''}
                        options={f.relation ? relatedOptions(f, relOptions, values) : undefined}
                        suggestions={f.suggest ? (suggestOptions[f.suggest] ?? []) : undefined}
                        disabled={busyField === f.name || locked}
                        onChange={(v) => {
                          setVal(f.name, v);
                          if (fieldErrors[f.name] && isNew)
                            setFieldErrors(({ [f.name]: _drop, ...rest }) => rest);
                        }}
                        onCommit={isNew || locked ? undefined : (v) => void commitField(f, v)}
                      />
                      {fieldErrors[f.name] && (
                        <span role="alert" className="text-xs text-danger">
                          {fieldErrors[f.name]}
                        </span>
                      )}
                      {ownedByProvider && source && (
                        <span className="text-xs text-fg-subtle">
                          {t('panel.ownedByProvider', {
                            provider: PROVIDER_LABEL[source.provider] ?? source.provider,
                          })}
                        </span>
                      )}
                      {f.localOnly && !isNew && source && PROVIDER_LABEL[source.provider] && (
                        <span className="text-xs text-fg-subtle">
                          {t('panel.localOnly', { provider: PROVIDER_LABEL[source.provider]! })}
                        </span>
                      )}
                    </div>
                  );
                };
                const groups = FIELD_GROUPS.map((g) => ({
                  g,
                  fields: visible.filter((f) => fieldGroup(f) === g),
                })).filter((x) => x.fields.length > 0);
                // Con un solo grupo no hay nada que desplegar: los campos van tal cual.
                if (groups.length <= 1) return visible.map(renderField);
                return groups.map(({ g, fields }) => (
                  <details
                    key={g}
                    // Un grupo cerrado con un error dentro se abre: si no, el aviso «revisa los campos» no se ve.
                    open={
                      OPEN_GROUPS.has(g) || fields.some((f) => fieldErrors[f.name]) || undefined
                    }
                    className="group/grp border-t border-line-subtle pt-2 first:border-0 first:pt-0"
                  >
                    <summary className="mb-2 flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-fg-subtle hover:text-fg-muted">
                      <ChevronRight
                        size={14}
                        aria-hidden
                        className="transition-transform group-open/grp:rotate-90"
                      />
                      {t(`panel.group.${g}`)}
                    </summary>
                    <div className="flex flex-col gap-3">{fields.map(renderField)}</div>
                  </details>
                ));
              })()}
              {error && <p className="text-sm text-danger">{error}</p>}
              {isNew && !canCreate && (
                // Entidad que NO se crea desde aquí (p. ej. opportunity: nace en Twenty). Sin esto el botón «Crear»
                // se quedaba sin hacer nada al pulsarlo, que es la peor forma de decir que no se puede.
                <p className="text-sm text-fg-muted">{t('panel.notCreatableHere')}</p>
              )}

              {/* Botones de fecha específicos de tarea/subtarea (Reprogramar + Pasar a hoy). */}
              {spec.entity === 'task' && !isNew && id && (
                <TaskPanelActions id={id} dueDate={toStr(raw?.dueDate) || null} />
              )}

              {/* Captura: Procesar/Descartar si no está resuelta; Eliminar siempre (también en solo lectura). */}
              {spec.entity === 'knowledge_inbox' && !isNew && id && (
                <InboxPanelActions
                  id={id}
                  resolved={lockedMeta.locked}
                  onDone={() => {
                    router.refresh();
                    close();
                  }}
                />
              )}

              {/* «Por revisar»: pasar a la biblioteca (sólo si está revisado) o enlace a lo ya guardado. */}
              {spec.entity === 'review_item' && !isNew && id && (
                <ReviewItemPanelActions
                  id={id}
                  status={toStr(raw?.status)}
                  knowledgeItemId={toStr(raw?.knowledgeItemId) || null}
                  onDone={() => {
                    router.refresh();
                    close();
                  }}
                />
              )}

              {/*
                Enlace al registro en su sistema de origen (la página de Notion, la ficha de Twenty…), en su propia
                línea ANTES de «Contexto» (owner 2026-09-02). Estaba enterrado dentro del bloque de contexto, que es
                donde se mira la procedencia, no donde se salta a leer el documento — y en la biblioteca ese salto es
                justo lo que se quiere hacer: el cuerpo del SOP vive en Notion, no en CT.
              */}
              {!isNew && spec.source && source?.url && (
                <p className="mt-1">
                  <ExternalSourceLink
                    url={source.url}
                    label={t('panel.openInProvider', {
                      provider: PROVIDER_LABEL[source.provider] ?? source.provider,
                    })}
                  />
                </p>
              )}

              {/* Espejos del registro (su página de Notion): enlace directo, ANTES del bloque de contexto, que es
                  donde se buscaba. No es lo mismo que la procedencia: el proyecto es nativo de CT y a la vez está
                  espejado, así que su «origen» no lleva a Notion. */}
              {!isNew &&
                mirrors.map((m) => (
                  <p key={m.provider} className="mt-2 text-xs">
                    <ExternalSourceLink
                      url={m.url}
                      label={t('panel.openInProvider', {
                        provider: PROVIDER_LABEL[m.provider] ?? m.provider,
                      })}
                    />
                  </p>
                ))}

              {!isNew && (raw || source) && (
                // Plegado por defecto (owner 2026-12-30): son metadatos que se consultan de vez en cuando, como el
                // historial. `<details>` nativo, igual que los grupos de campos.
                <details className="group/ctx mt-2 border-t border-line pt-3">
                  <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-medium uppercase tracking-wide text-fg-subtle hover:text-fg-muted">
                    <ChevronRight
                      size={14}
                      aria-hidden
                      className="transition-transform group-open/ctx:rotate-90"
                    />
                    {t('field.context')}
                  </summary>
                  <div className="mt-2 flex flex-col gap-2">
                  {/* Campos heredados de solo lectura (p. ej. Proyecto/Oportunidad de una tarea): solo si tienen valor. */}
                  {spec.fields
                    .filter((f) => f.context)
                    .map((f) => {
                      const val = f.derivedFrom ? (derived[f.name] ?? '') : (values[f.name] ?? '');
                      if (!val) return null;
                      const label = f.relation
                        ? (relOptions[f.relation.source]?.find((o) => o.value === val)?.label ??
                          val)
                        : f.type === 'select'
                          ? enumLabel(val)
                          : val;
                      return (
                        <ContextRow key={f.name} label={f.label}>
                          {label}
                        </ContextRow>
                      );
                    })}
                  {/* Sólo la procedencia: el enlace ya está arriba, y repetirlo aquí daba dos enlaces al mismo sitio. */}
                  {spec.source && source && (
                    <ContextRow label={t('field.sourceType')}>
                      <SourceBadge source={source.provider} />
                    </ContextRow>
                  )}
                  {raw?.createdAt != null && (
                    <ContextRow label={t('meta.createdAt')}>{fmtDate(raw.createdAt)}</ContextRow>
                  )}
                  {raw?.updatedAt != null && (
                    <ContextRow label={t('meta.updatedAt')}>{fmtDate(raw.updatedAt)}</ContextRow>
                  )}
                  </div>
                </details>
              )}
              {/* E-15: notas del registro («qué hablamos»). Va ANTES del historial: se escribe y se lee a
                  menudo, mientras que el historial se consulta de vez en cuando. */}
              {!isNew && id && spec.notes !== false && <RecordNotes entity={spec.auditEntity ?? spec.entity} id={id} />}
              {/* F-4: historial campo a campo del registro (se carga al desplegarlo). */}
              {!isNew && id && (
                <RecordHistory
                  entity={spec.auditEntity ?? spec.entity}
                  id={id}
                  labels={Object.fromEntries(spec.fields.map((f) => [f.name, f.label]))}
                />
              )}
            </div>
          )}
        </div>

        {/* Barra de acciones fija abajo (fase 3): crear se ve siempre, por largo que sea el formulario. Editando,
            lleva la ficha completa (antes apretada en la cabecera) y cerrar. */}
        {!loading && (
          <footer className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
            {isNew ? (
              <span className="text-xs text-fg-subtle">
                {spec.fields.some((f) => f.required) && t('panel.requiredHint')}
              </span>
            ) : (
              <span>
                {/* La ficha completa solo para entidades con secciones internas. Una SUBTAREA (task con
                    parentTaskId) es panel-only: no ofrece ficha ni, por tanto, sub-subtareas. */}
                {id && spec.detailPath && !raw?.parentTaskId && (
                  <Link href={spec.detailPath(id)} className="text-sm text-link underline">
                    {t('panel.openFullRecord')}
                  </Link>
                )}
              </span>
            )}
            <div className="flex items-center gap-2">
              {!isNew && id && spec.archivable && !archived && (
                <button type="button" onClick={() => void archive()} className={btnSecondary}>
                  {t('common.archive')}
                </button>
              )}
              <button type="button" onClick={close} className={btnSecondary}>
                {isNew ? t('common.cancel') : t('common.close')}
              </button>
              {isNew && canCreate && (
                <button
                  type="button"
                  onClick={() => void create()}
                  disabled={creating}
                  className={btnPrimary}
                >
                  {creating ? t('panel.creating') : t('common.create')}
                </button>
              )}
            </div>
          </footer>
        )}
      </aside>
    </>
  );
}

/**
 * Opciones de un campo de relación, acotadas por `dependsOn` cuando toca: si ya se eligió el cliente, sólo se
 * ofrecen sus contactos. La opción YA GUARDADA se conserva aunque no encaje en el filtro — si no, un contacto
 * asignado antes de cambiar de cliente desaparecería del desplegable y parecería que se ha borrado.
 */
function relatedOptions(
  field: PanelField,
  all: Record<string, { value: string; label: string; dep: string | null }[]>,
  values: Values,
): { value: string; label: string }[] {
  const opts = all[field.relation!.source] ?? [];
  const dep = field.relation!.dependsOn;
  if (!dep) return opts;
  const parent = values[dep.field];
  if (!parent) return opts; // sin cliente elegido, se ofrecen todos
  const current = values[field.name];
  return opts.filter((o) => o.dep === parent || o.value === current);
}

/** Errores de validación del servidor (Zod `flatten()`), por campo y con texto nuestro: el de Zod sale en inglés. */
function serverFieldErrors(err: { details?: unknown }): Record<string, string> {
  const fe = (err.details as { fieldErrors?: Record<string, string[] | undefined> } | undefined)
    ?.fieldErrors;
  if (!fe) return {};
  return Object.fromEntries(
    Object.entries(fe)
      .filter(([, v]) => v && v.length > 0)
      .map(([k]) => [k, t('panel.fieldInvalid')]),
  );
}

/** Al autoguardar: si la validación señala justo este campo, el aviso corto; si no, el mensaje del servidor. */
function friendlyFieldError(err: { details?: unknown }, key: string): string | null {
  return serverFieldErrors(err)[key] ?? null;
}

function ContextRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-fg-muted">{label}</span>
      <span className="text-right text-fg">{children}</span>
    </div>
  );
}

/** «Seleccionar cliente…»: lo que se ve en un selector vacío (F-44; antes un «—» que no decía qué elegir). */
function fieldPlaceholder(field: PanelField): string {
  return field.placeholder ?? t('select.choose', { field: field.label.toLowerCase() });
}

function FieldControl({
  field,
  value,
  options,
  suggestions,
  disabled,
  onChange,
  onCommit,
}: {
  field: PanelField;
  value: string;
  options?: { value: string; label: string }[];
  suggestions?: string[];
  disabled: boolean;
  onChange: (value: string) => void;
  onCommit?: (value: string) => void;
}) {
  if (field.type === 'textarea') {
    return (
      <textarea
        className={`${inputCls} min-h-20`}
          aria-label={field.label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onCommit?.(e.target.value)}
        // En un textarea Enter es un salto de línea, así que guardar es ⌘/Ctrl+Enter. Sin esto había que salir del
        // campo con el ratón para que se guardara.
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.currentTarget.blur(); // el blur es la única vía de guardado: así no se guarda dos veces
          }
        }}
      />
    );
  }
  if (field.type === 'select') {
    // El valor ACTUAL entra en la lista aunque ya no se ofrezca (caso de `ARCHIVED`, retirado de los selectores el
    // 2026-09-27): si no, el desplegable aparecería vacío para las filas que lo tenían y no habría forma de sacarlas.
    const options = field.options ?? [];
    // Estado de dos valores → interruptor (owner 2026-12-30). Vacío cuenta como apagado (p. ej. al crear).
    const binary = binaryStatus(options);
    if (binary && (value === '' || value === binary.on || value === binary.off)) {
      const set = (on: boolean) => {
        const v = on ? binary.on : binary.off;
        onChange(v);
        onCommit?.(v);
      };
      return (
        <Switch
          checked={value === binary.on}
          onChange={set}
          label={value ? enumLabel(value) : enumLabel(binary.off)}
          ariaLabel={field.label}
          disabled={disabled}
        />
      );
    }
    const choices = value && !options.includes(value) ? [value, ...options] : options;
    return (
      <select
        aria-label={field.label}
        className={inputCls}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value);
          onCommit?.(e.target.value);
        }}
      >
        <option value="">{fieldPlaceholder(field)}</option>
        {choices.map((o) => (
          <option key={o} value={o}>
            {enumLabel(o)}
          </option>
        ))}
      </select>
    );
  }
  if (field.type === 'relation') {
    return (
      <SearchableSelect
        value={value}
        onChange={(v) => {
          onChange(v);
          onCommit?.(v);
        }}
        options={options ?? []}
        placeholder={fieldPlaceholder(field)}
        clearLabel={t('select.clear')}
        block
        disabled={disabled}
      />
    );
  }
  if (field.type === 'boolean') {
    return (
      <label className="inline-flex items-center gap-2">
        <input
          type="checkbox"
            aria-label={field.label}
          className="h-4 w-4 accent-primary"
          checked={value === 'true'}
          disabled={disabled}
          onChange={(e) => {
            const v = String(e.target.checked);
            onChange(v);
            onCommit?.(v);
          }}
        />
        {/* Etiqueta fija: el título del campo ("Tarea/Proyecto personal") ya indica el sentido; marcado = sí. */}
        <span className="text-fg-muted">{t('common.yes')}</span>
      </label>
    );
  }
  // Campo de texto libre con SUGERENCIAS (p. ej. "Sector"): combobox con buscador + entrada de valor nuevo.
  // Sustituye al <datalist> nativo (que no mostraba opciones al hacer clic sin teclear).
  if (field.suggest) {
    return (
      <SearchableSelect
        value={value}
        onChange={(v) => {
          onChange(v);
          onCommit?.(v);
        }}
        options={(suggestions ?? []).map((s) => ({ value: s, label: s }))}
        placeholder={fieldPlaceholder(field)}
        clearLabel={t('select.clear')}
        allowCustom
        block
        disabled={disabled}
      />
    );
  }
  return (
    <input
      aria-label={field.label}
      className={inputCls}
      type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => onCommit?.(e.target.value)}
      // Enter guarda y suelta el foco (petición del owner): antes había que hacer clic fuera del campo, y en un
      // formulario de varios campos eso no es evidente. El guardado sigue pasando por el blur, una sola vía.
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}
