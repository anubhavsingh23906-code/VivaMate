import { describe, expect, it } from 'vitest';
import { defaultSetup, subjects, validateSetup, type VivaSetup } from '@/lib/viva';
import { createVivaApi } from '@/lib/viva-api';
describe('Viva setup rules', () => {
  it('supports each requested subject', () => { expect(subjects).toHaveLength(6); for (const subject of subjects) expect(validateSetup({ ...defaultSetup, subject })).toBe(true); });
  it('supports the three requested difficulties', () => { for (const difficulty of ['Beginner', 'Intermediate', 'Advanced'] as const) expect(validateSetup({ ...defaultSetup, difficulty })).toBe(true); expect(validateSetup({ ...defaultSetup, difficulty: 'Expert' } as unknown as VivaSetup)).toBe(false); });
  it('allows only 5, 10, and 15 minute examinations', () => { for (const duration of [5, 10, 15] as const) expect(validateSetup({ ...defaultSetup, duration })).toBe(true); expect(validateSetup({ ...defaultSetup, duration: 20 } as unknown as VivaSetup)).toBe(false); });
  it('rejects an invalid setup before making a backend call', () => { const api = createVivaApi('https://example.invalid', async () => null); expect(() => api.start({ ...defaultSetup, duration: 20 } as unknown as VivaSetup)).toThrow('Invalid viva setup'); });
});
