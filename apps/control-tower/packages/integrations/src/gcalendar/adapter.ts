import type { CalendarSourceAdapter, CalendarPullResult } from '../types';
import type { CalendarDataSource } from './client';
import { mapCalendarEvent } from './mapper';

/** Adapter de Google Calendar: pull de eventos → referencias read-only (se cachean como calendar_events). */
export class CalendarAdapter implements CalendarSourceAdapter {
  readonly provider = 'GCALENDAR';
  constructor(private readonly source: CalendarDataSource) {}

  async pull(): Promise<CalendarPullResult> {
    const events = await this.source.events();
    // La «ubicación de trabajo» (`workingLocation`: Oficina, Casa…) no es una cita sino una marca de todo el día
    // (F-50): sin este filtro salía cada día en la agenda y en «eventos de hoy» de Inicio. Las ausencias y el tiempo
    // de concentración sí se quedan: ocupan tiempo de verdad.
    return { events: events.filter((e) => e.eventType !== 'workingLocation').map(mapCalendarEvent) };
  }
}
