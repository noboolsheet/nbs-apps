import { describe, it, expect } from 'vitest';
import { zonedDayRange, zonedWindowRange } from './sync-calendar';

describe('zonedDayRange', () => {
  it('UTC: límites del día en curso', () => {
    const now = new Date('2026-08-13T18:00:00Z');
    const { dayStart, dayEnd, today } = zonedDayRange(now, 'UTC');
    expect(today).toBe('2026-08-13');
    expect(dayStart.toISOString()).toBe('2026-08-13T00:00:00.000Z');
    expect(dayEnd.toISOString()).toBe('2026-08-14T00:00:00.000Z');
  });

  it('America/New_York (EDT, verano): medianoche local = 04:00Z', () => {
    const now = new Date('2026-08-13T18:00:00Z'); // 14:00 en NY
    const { dayStart, dayEnd, today } = zonedDayRange(now, 'America/New_York');
    expect(today).toBe('2026-08-13');
    expect(dayStart.toISOString()).toBe('2026-08-13T04:00:00.000Z');
    expect(dayEnd.toISOString()).toBe('2026-08-14T04:00:00.000Z');
  });

  it('Europe/Rome, domingo de cambio a invierno: el día dura 25 horas', () => {
    const now = new Date('2026-10-25T12:00:00Z');
    const { dayStart, dayEnd } = zonedDayRange(now, 'Europe/Rome');
    expect(dayStart.toISOString()).toBe('2026-10-24T22:00:00.000Z'); // 00:00 CEST
    expect(dayEnd.toISOString()).toBe('2026-10-25T23:00:00.000Z'); // 00:00 CET del lunes
  });

  it('America/Los_Angeles: cruce de día (instante que aún es "ayer" local)', () => {
    const now = new Date('2026-08-13T02:00:00Z'); // 19:00 del 12 en LA (PDT, UTC-7)
    const { dayStart, today } = zonedDayRange(now, 'America/Los_Angeles');
    expect(today).toBe('2026-08-12');
    expect(dayStart.toISOString()).toBe('2026-08-12T07:00:00.000Z');
  });

  it('tz nula → UTC', () => {
    const now = new Date('2026-08-13T18:00:00Z');
    const { today } = zonedDayRange(now, null);
    expect(today).toBe('2026-08-13');
  });
});

describe('zonedWindowRange (Fase 5: ventana del sync)', () => {
  it('Europe/Rome: 31 días atrás y 90 adelante, cada extremo con su propio horario (CET/CEST)', () => {
    const now = new Date('2026-12-27T10:00:00Z');
    const { start, end, today } = zonedWindowRange(now, 'Europe/Rome', 31, 90);
    expect(today).toBe('2026-12-27');
    // 26/11/2026 00:00 en Roma (CET, UTC+1) = 25/11 23:00Z
    expect(start.toISOString()).toBe('2026-11-25T23:00:00.000Z');
    // 27/12 + 91 días = 28/03/2027. El cambio a CEST es ese día a las 02:00, así que su medianoche es todavía CET.
    expect(end.toISOString()).toBe('2027-03-27T23:00:00.000Z');
    // Con un extremo ya en verano, el offset es el de CEST (UTC+2): 1/04/2027 00:00 → 31/03 22:00Z.
    const summer = zonedWindowRange(now, 'Europe/Rome', 0, 94);
    expect(summer.end.toISOString()).toBe('2027-03-31T22:00:00.000Z');
  });
});
