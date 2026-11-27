import { describe, expect, it } from 'vitest';
import { formatAge, parseDuration } from '../src/duration.js';

describe('parseDuration', () => {
  it('parses units', () => {
    expect(parseDuration('90m')).toBe(90 * 60_000);
    expect(parseDuration('36h')).toBe(36 * 3_600_000);
    expect(parseDuration('7d')).toBe(7 * 86_400_000);
    expect(parseDuration('2w')).toBe(14 * 86_400_000);
    expect(parseDuration('1.5d')).toBe(36 * 3_600_000);
    expect(parseDuration(24)).toBe(86_400_000);
  });
  it('treats never/off as no TTL', () => {
    expect(parseDuration('never')).toBeNull();
    expect(parseDuration('off')).toBeNull();
    expect(parseDuration(undefined)).toBeNull();
  });
  it('rejects junk', () => {
    expect(() => parseDuration('7 days')).toThrow(/invalid duration/);
    expect(() => parseDuration('')).toThrow();
  });
  it('formats ages', () => {
    expect(formatAge(null)).toBe('unknown');
    expect(formatAge(30 * 60_000)).toBe('30m');
    expect(formatAge(5 * 3_600_000)).toBe('5h');
    expect(formatAge(9 * 86_400_000)).toBe('9d');
  });
});
