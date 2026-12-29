import { describe, it, expect } from 'vitest';
import { mapDriveFile } from './mapper';

describe('drive mapper', () => {
  it('mapea archivo con webViewLink y mimeType', () => {
    const f = mapDriveFile({ id: 'f1', name: 'Propuesta.pdf', mimeType: 'application/pdf', webViewLink: 'https://drive.google.com/file/f1' });
    expect(f).toMatchObject({ externalId: 'f1', name: 'Propuesta.pdf', mimeType: 'application/pdf', url: 'https://drive.google.com/file/f1' });
  });

  it('trae la carpeta (la raíz es «») y la fecha de modificación; una fecha rota queda vacía', () => {
    const f = mapDriveFile({ id: 'f3', name: 'x', folderPath: '', modifiedTime: '2026-12-01T10:00:00.000Z' });
    expect(f.folderPath).toBe('');
    expect(f.modifiedAt?.toISOString()).toBe('2026-12-01T10:00:00.000Z');
    expect(mapDriveFile({ id: 'f4', modifiedTime: 'no' }).modifiedAt).toBeUndefined();
  });

  it('fallback de nombre', () => {
    const f = mapDriveFile({ id: 'f2' });
    expect(f.name).toBe('(archivo sin nombre)');
  });
});
