import { describe, it, expect } from 'vitest';
import { integrationHealth, runSummary, runTone, systemChecks } from './system-health';

const at = '2026-12-29T07:00:00Z';

describe('integrationHealth', () => {
  it('manda lo peor: error, sync fallida, saltados, ok', () => {
    expect(integrationHealth({ status: 'ERROR' }).tone).toBe('error');
    const failed = integrationHealth({ status: 'ACTIVE', lastRun: { status: 'FAILED', startedAt: at, error: 'HTTP 401' } });
    expect(failed.tone).toBe('error');
    expect(failed.text).toContain('HTTP 401');
    expect(integrationHealth({ status: 'ACTIVE', lastRun: { status: 'COMPLETED_WITH_WARNINGS', startedAt: at, skippedCount: 2 } }).tone).toBe('warning');
    expect(integrationHealth({ status: 'ACTIVE', lastRun: { status: 'COMPLETED', startedAt: at } }).tone).toBe('ok');
  });
  it('desactivada o sin sincronizar no son fallos', () => {
    expect(integrationHealth({ status: 'DISABLED' }).tone).toBe('idle');
    expect(integrationHealth({ status: 'ACTIVE' }).tone).toBe('idle');
  });
});

describe('runSummary / runTone', () => {
  it('oculta los ceros y deja el error delante', () => {
    expect(runSummary({ archived: 3, skipped: 0 })).toMatch(/3/);
    expect(runSummary({ archived: 0 })).not.toMatch(/0/);
    expect(runSummary(null, 'boom')).toBe('boom');
  });
  it('traduce el estado a tono', () => {
    expect(runTone('FAILED')).toBe('error');
    expect(runTone('COMPLETED_WITH_WARNINGS')).toBe('warning');
    expect(runTone(null)).toBe('idle');
  });
});

describe('systemChecks', () => {
  const now = new Date('2026-12-29T12:00:00Z');
  const base = { db: { ok: true, latencyMs: 3 }, workerLastSeen: new Date('2026-12-29T07:00:00Z'), integrationTones: ['ok' as const], failedPushes: 0, failedJobs: 0, now };
  it('todo bien: cinco líneas en verde', () => {
    const c = systemChecks(base);
    expect(c).toHaveLength(5);
    expect(c.every((x) => x.tone === 'ok')).toBe(true);
  });
  it('lo que falla va primero y lleva adónde ir', () => {
    const c = systemChecks({ ...base, integrationTones: ['ok', 'error'], failedPushes: 2 });
    expect(c[0]!.tone).toBe('error');
    expect(c.filter((x) => x.tone === 'error').map((x) => x.key).sort()).toEqual(['integrations', 'pushes']);
    expect(c.find((x) => x.key === 'integrations')!.href).toBe('/automation/integrations');
  });
  it('un worker que no se mueve en más de un día avisa', () => {
    expect(systemChecks({ ...base, workerLastSeen: new Date('2026-12-27T07:00:00Z') }).find((x) => x.key === 'worker')!.tone).toBe('warning');
    expect(systemChecks({ ...base, workerLastSeen: null }).find((x) => x.key === 'worker')!.tone).toBe('warning');
  });
});
