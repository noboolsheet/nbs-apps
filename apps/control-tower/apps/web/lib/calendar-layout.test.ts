import { describe, it, expect } from 'vitest';
import { layoutTimed, MIN_VISIBLE_MIN } from './calendar-layout';

describe('cuadrícula horaria del Calendario (plan UI/UX, fase 5)', () => {
  it('dos eventos que se solapan se reparten el ancho; uno aparte, entero', () => {
    const r = layoutTimed([
      { id: 'a', time: '09:00', endTime: '10:00' },
      { id: 'b', time: '09:30', endTime: '10:30' },
      { id: 'c', time: '11:00', endTime: '12:00' },
    ]);
    const by = Object.fromEntries(r.map((p) => [p.item.id, p]));
    expect([by.a!.col, by.a!.cols]).toEqual([0, 2]);
    expect([by.b!.col, by.b!.cols]).toEqual([1, 2]);
    expect([by.c!.col, by.c!.cols]).toEqual([0, 1]);
  });

  it('reutiliza la columna que queda libre dentro del mismo grupo', () => {
    const r = layoutTimed([
      { id: 'a', time: '09:00', endTime: '12:00' },
      { id: 'b', time: '09:00', endTime: '10:00' },
      { id: 'c', time: '10:00', endTime: '11:00' },
    ]);
    const by = Object.fromEntries(r.map((p) => [p.item.id, p]));
    expect(by.c!.col).toBe(by.b!.col);
    expect(by.a!.cols).toBe(2);
  });

  it('sin fin dura media hora; lo que pasa de medianoche llega al final del día; lo corto se ve', () => {
    const r = layoutTimed([
      { id: 'a', time: '08:00', endTime: null },
      { id: 'b', time: '23:00', endTime: '01:00' },
      { id: 'c', time: '15:00', endTime: '15:05' },
      { id: 'd', time: null },
    ]);
    const by = Object.fromEntries(r.map((p) => [p.item.id, p]));
    expect(by.a!.end - by.a!.start).toBe(30);
    expect(by.b!.end).toBe(24 * 60);
    expect(by.c!.end - by.c!.start).toBe(MIN_VISIBLE_MIN);
    expect(by.d).toBeUndefined();
  });
});
