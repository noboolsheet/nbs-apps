import { describe, it, expect } from 'vitest';
import { checkIntegrationConfiguration, extractDriveFolderId, extractNotionId } from './integration-config';

const NID = '0123456789abcdef0123456789abcdef';

describe('extractNotionId', () => {
  it('acepta el id con o sin guiones y la URL de la base de datos', () => {
    expect(extractNotionId(NID)).toBe(NID);
    expect(extractNotionId('01234567-89ab-cdef-0123-456789abcdef')).toBe(NID);
    expect(extractNotionId(`https://www.notion.so/espacio/Decisiones-${NID}?v=fedcba9876543210fedcba9876543210`)).toBe(NID);
    expect(extractNotionId('no')).toBeNull();
    expect(extractNotionId('')).toBeNull();
  });
});

describe('extractDriveFolderId', () => {
  it('acepta el id y las dos formas de URL', () => {
    expect(extractDriveFolderId('1AbC_def-ghiJKL')).toBe('1AbC_def-ghiJKL');
    expect(extractDriveFolderId('https://drive.google.com/drive/folders/1AbC_def-ghiJKL?usp=sharing')).toBe('1AbC_def-ghiJKL');
    expect(extractDriveFolderId('https://drive.google.com/open?id=1AbC_def-ghiJKL')).toBe('1AbC_def-ghiJKL');
    expect(extractDriveFolderId('corto')).toBeNull();
  });
});

describe('checkIntegrationConfiguration', () => {
  it('da por buena una configuración correcta y deja pasar otras claves', () => {
    expect(checkIntegrationConfiguration('NOTION', { databases: { decisions: NID }, otra: 1 })).toEqual([]);
    expect(checkIntegrationConfiguration('GDRIVE', { folderId: '1AbC_def-ghiJKL' })).toEqual([]);
    expect(checkIntegrationConfiguration('TWENTY', { fields: { x: 'y' } })).toEqual([]);
  });
  it('señala la clave mal escrita, el id raro y la forma equivocada', () => {
    expect(checkIntegrationConfiguration('NOTION', { databases: { decision: NID } })[0]).toMatch(/decision/);
    expect(checkIntegrationConfiguration('NOTION', { databases: { decisions: 'x' } })).toHaveLength(1);
    expect(checkIntegrationConfiguration('GDRIVE', { folderId: 3 })).toHaveLength(1);
    expect(checkIntegrationConfiguration('NOTION', [])).toHaveLength(1);
  });
});
