import type { DriveRawFile } from './client';
import type { NormalizedDriveFile } from '../types';

/** Mapea un archivo crudo de Drive a una referencia normalizada (metadata + URL). Defensivo. */
function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

function date(v: unknown): Date | undefined {
  if (typeof v !== 'string') return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function mapDriveFile(raw: DriveRawFile): NormalizedDriveFile {
  return {
    externalId: raw.id,
    name: str(raw.name) ?? '(archivo sin nombre)',
    mimeType: str(raw.mimeType),
    url: str(raw.webViewLink),
    // `''` es la raíz y se conserva; `undefined` = listado sin carpeta configurada (no se sabe dónde está).
    folderPath: typeof raw.folderPath === 'string' ? raw.folderPath : undefined,
    modifiedAt: date(raw.modifiedTime),
  };
}
