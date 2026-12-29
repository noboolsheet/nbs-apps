import { describe, it, expect } from 'vitest';
import { parseServiceType, SERVICE_TYPE } from './enums';

describe('tipo de servicio (M53)', () => {
  it('lee el código, el español y los valores antiguos', () => {
    expect(parseServiceType('CONSULTING')).toBe('CONSULTING');
    expect(parseServiceType('Consultoría')).toBe('CONSULTING');
    expect(parseServiceType(' Consulting & Building ')).toBe('DEVELOPMENT');
    expect(parseServiceType('Automatizar Procesos')).toBe('AUTOMATION');
    expect(parseServiceType('marketing')).toBe('MARKETING');
  });
  it('lo desconocido o vacío es null, nunca un error', () => {
    expect(parseServiceType('Otra cosa')).toBeNull();
    expect(parseServiceType('')).toBeNull();
    expect(parseServiceType(null)).toBeNull();
  });
  it('cada código se lee a sí mismo', () => {
    for (const c of SERVICE_TYPE) expect(parseServiceType(c)).toBe(c);
  });
});
