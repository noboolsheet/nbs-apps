import { describe, it, expect } from 'vitest';
import { parseYearParam } from './coerce';

describe('parseYearParam (F-50 #11)', () => {
  it('acepta un año razonable y descarta lo demás sin lanzar', () => {
    expect(parseYearParam('2027')).toBe(2027);
    for (const raw of [null, undefined, '', '1e10', '2026.5', 'abc', '1999', '2101', '-2026']) {
      expect(parseYearParam(raw), String(raw)).toBeUndefined();
    }
  });
});
