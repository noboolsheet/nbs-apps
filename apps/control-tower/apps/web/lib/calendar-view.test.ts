import { describe, it, expect } from 'vitest';
import { calendarHref, parseCalendarView, parseHidden } from './calendar-view';

describe('vistas y filtros del Calendario', () => {
  it('vista desconocida → Mes', () => {
    expect(parseCalendarView(undefined)).toBe('month');
    expect(parseCalendarView('agenda')).toBe('agenda');
  });
  it('los filtros ignoran lo desconocido y salen en orden fijo', () => {
    const h = parseHidden('fiscal,nope,event');
    expect([...h].sort()).toEqual(['event', 'fiscal']);
    expect(calendarHref({ view: 'week', date: '2026-12-29', hide: h })).toBe('/calendar?view=week&date=2026-12-29&hide=event%2Cfiscal');
    expect(calendarHref({ view: 'day', date: '2026-12-29', hide: new Set() })).toBe('/calendar?view=day&date=2026-12-29');
  });
});
