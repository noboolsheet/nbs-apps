import { describe, it, expect } from 'vitest';
import { PORTFOLIO_CONFIDENTIALITY_CHECKS, confidentialityProgress, portfolioBlocker, portfolioStage } from './portfolio';

const all = Object.fromEntries(PORTFOLIO_CONFIDENTIALITY_CHECKS.map((k) => [k, true]));

describe('confidentialityProgress', () => {
  it('cuenta sólo los puntos que existen y marcados', () => {
    expect(confidentialityProgress(null)).toEqual({ done: 0, total: 5, complete: false });
    expect(confidentialityProgress({ clientConsent: true, noSecrets: false, viejo: true }).done).toBe(1);
    expect(confidentialityProgress(all).complete).toBe(true);
  });
});

describe('portfolioStage', () => {
  it('publicable manda sobre la preparación; publicado sobre todo', () => {
    expect(portfolioStage({ status: 'CANDIDATE', visibility: 'INTERNAL' })).toBe('candidates');
    expect(portfolioStage({ status: 'IN_PREPARATION', visibility: 'PRIVATE' })).toBe('preparation');
    expect(portfolioStage({ status: 'IN_PREPARATION', visibility: 'PUBLISHABLE' })).toBe('publishable');
    expect(portfolioStage({ status: 'PUBLISHED', visibility: 'PUBLISHABLE' })).toBe('published');
    expect(portfolioStage({ status: 'NOT_ELIGIBLE', visibility: 'INTERNAL' })).toBe('other');
  });
});

describe('portfolioBlocker', () => {
  const base = { status: 'IN_PREPARATION', visibility: 'INTERNAL', confidentialityChecks: {} };
  it('no se marca publicable sin la comprobación completa', () => {
    expect(portfolioBlocker(base, { visibility: 'PUBLISHABLE' })).toBe('CONFIDENTIALITY_PENDING');
    expect(portfolioBlocker({ ...base, confidentialityChecks: all }, { visibility: 'PUBLISHABLE' })).toBeNull();
  });
  it('no se publica sin ser publicable', () => {
    expect(portfolioBlocker(base, { status: 'PUBLISHED' })).toBe('NOT_PUBLISHABLE');
    expect(portfolioBlocker({ ...base, visibility: 'PUBLISHABLE', confidentialityChecks: all }, { status: 'PUBLISHED' })).toBeNull();
  });
  it('lo demás no tiene requisitos', () => {
    expect(portfolioBlocker(base, { visibility: 'PRIVATE' })).toBeNull();
    expect(portfolioBlocker(base, { status: 'CANDIDATE' })).toBeNull();
  });
  it('una pieza de antes de M55, publicada sin comprobación, se puede despublicar y descartar (F-49 #18)', () => {
    const legacy = { status: 'PUBLISHED', visibility: 'PUBLISHABLE', confidentialityChecks: null };
    expect(portfolioBlocker(legacy, { status: 'DISCARDED' })).toBeNull();
    expect(portfolioBlocker(legacy, { status: 'IN_PREPARATION' })).toBeNull();
    // …pero volver a publicarla sí pide la comprobación.
    expect(portfolioBlocker({ ...legacy, status: 'IN_PREPARATION' }, { status: 'PUBLISHED' })).toBe('CONFIDENTIALITY_PENDING');
  });
});
