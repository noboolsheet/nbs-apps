'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { postJson } from '@/lib/client';
import { fieldCls } from '@/components/ui/input';
import { btnPrimary } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

/**
 * Entrada rápida de Tareas (plan UI/UX, fase 4): escribir y Enter. Nace **personal** (como las que salen del bloc de
 * notas) y, en Mi día, con fecha de hoy; para colgarla de una colaboración o cambiarle algo, se abre en el panel.
 * El campo no se vacía hasta que el servidor la acepta: si falla, lo escrito sigue ahí.
 */
export function TaskQuickAdd({ dueDate }: { dueDate: string | null }) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function add() {
    const value = title.trim();
    if (!value || busy) return;
    setBusy(true);
    const res = await postJson('/api/v1/tasks', {
      title: value,
      personal: true,
      ...(dueDate ? { dueDate } : {}),
    });
    setBusy(false);
    if (res.error) {
      toast({ message: res.error.message, tone: 'error' });
      return;
    }
    setTitle('');
    toast({ message: t('tasks.quickAdded', { title: value }) });
    router.refresh();
    inputRef.current?.focus();
  }

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <input
        ref={inputRef}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={
          dueDate
            ? t('tasks.quickAddToday', { date: formatDate(dueDate) })
            : t('tasks.quickAddNoDate')
        }
        aria-label={t('tasks.quickAddLabel')}
        maxLength={300}
        className={`h-9 min-w-0 flex-1 ${fieldCls}`}
      />
      <button type="submit" disabled={busy || !title.trim()} className={btnPrimary}>
        <Plus size={14} aria-hidden />
        {t('tasks.quickAddButton')}
      </button>
    </form>
  );
}
