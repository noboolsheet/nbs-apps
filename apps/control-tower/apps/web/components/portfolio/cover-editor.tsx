'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { patchJson } from '@/lib/client';
import { btnGhost } from '@/components/ui/button';
import { PortfolioCover } from '@/components/portfolio/cover';
import { t } from '@/lib/i18n';

const WIDTH = 960;
const HEIGHT = 540;
const JPEG_QUALITY = 0.8;

/**
 * Subir o quitar la portada (fase 10 UI/UX). Igual que la foto de perfil: se recorta a 16:9 y se reduce en el
 * navegador, y se guarda como data URL. No hay almacenamiento de ficheros ni imágenes de fuera (la CSP no las deja).
 */
export function CoverEditor({ id, image, type }: { id: string; image: string | null; type: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(coverImage: string | null) {
    setBusy(true);
    setError(null);
    const res = await patchJson(`/api/v1/portfolio-items/${id}`, { coverImage });
    setBusy(false);
    if (res.error) setError(res.error.message);
    else router.refresh();
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return setError(t('portfolio.coverError'));
    try {
      await save(await toCover(file));
    } catch {
      setError(t('portfolio.coverError'));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <PortfolioCover image={image} type={type} className="rounded-lg border border-line" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnGhost} disabled={busy} onClick={() => input.current?.click()}>
          {image ? t('portfolio.coverChange') : t('portfolio.coverUpload')}
        </button>
        {image && (
          <button type="button" className={`${btnGhost} text-danger`} disabled={busy} onClick={() => void save(null)}>
            {t('common.unset')}
          </button>
        )}
        <input ref={input} type="file" accept="image/*" hidden onChange={onPick} />
      </div>
      <p className="text-xs text-fg-subtle">{t('portfolio.coverHint')}</p>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

/** Recorte central a 16:9 y reducción a 960×540 como máximo. */
async function toCover(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const ratio = WIDTH / HEIGHT;
  let sw = bitmap.width;
  let sh = sw / ratio;
  if (sh > bitmap.height) {
    sh = bitmap.height;
    sw = sh * ratio;
  }
  const scale = Math.min(1, WIDTH / sw);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const cx = canvas.getContext('2d');
  if (!cx) throw new Error('canvas');
  cx.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}
