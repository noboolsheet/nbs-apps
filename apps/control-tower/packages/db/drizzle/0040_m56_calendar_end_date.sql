-- M56 (F-49 #5): fin de los eventos de día completo. Google lo da exclusivo (5–9 ene → 2027-01-10); sin él, unas
-- vacaciones de varios días sólo salían el primero. Se rellena en el siguiente sync de Calendar.
ALTER TABLE "calendar_events" ADD COLUMN "end_date" date;
