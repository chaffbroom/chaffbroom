import { describe, expect, it } from 'vitest';
import { DEFAULT_PRICES, priceRunner, toMicros, type PricingContext } from '../src/prices.js';

const ctx = (over: Partial<PricingContext> = {}): PricingContext => ({ table: DEFAULT_PRICES, runnerMap: {}, isPublic: false, ...over });

describe('price table', () => {
  it('records its source and dates', () => {
    expect(DEFAULT_PRICES.source).toBe('https://docs.github.com/en/billing/reference/actions-runner-pricing');
    expect(DEFAULT_PRICES.retrieved).toBe('2026-10-27');
    expect(DEFAULT_PRICES.effective).toBe('2026-01-01');
    expect(DEFAULT_PRICES.selfHosted.rate).toBe(0);
    expect(DEFAULT_PRICES.selfHosted.note).toMatch(/postponed/);
  });

  it('has the 2026 per-minute rates for the standard runners', () => {
    const r = (sku: string) => DEFAULT_PRICES.skus[sku]!.rate;
    expect(r('actions_linux_slim')).toBe(0.002);
    expect(r('actions_linux')).toBe(0.006);
    expect(r('actions_linux_arm')).toBe(0.005);
    expect(r('actions_windows')).toBe(0.01);
    expect(r('actions_macos')).toBe(0.062);
    expect(r('linux_96_core')).toBe(0.252);
    expect(r('macos_xl')).toBe(0.102);
  });

  it('every label points at a known SKU', () => {
    for (const [label, sku] of Object.entries({ ...DEFAULT_PRICES.labels, ...DEFAULT_PRICES.labelsUnverified })) {
      if (label.startsWith('$')) continue;
      expect(DEFAULT_PRICES.skus[sku], label).toBeDefined();
    }
  });
});

describe('priceRunner', () => {
  it('maps standard labels', () => {
    expect(priceRunner({ labels: ['ubuntu-latest'] }, ctx())).toMatchObject({ kind: 'hosted', sku: 'actions_linux', microsPerMinute: 6000 });
    expect(priceRunner({ labels: ['macos-15-intel'] }, ctx())).toMatchObject({ sku: 'actions_macos', microsPerMinute: 62000 });
    expect(priceRunner({ labels: ['ubuntu-slim'] }, ctx())).toMatchObject({ sku: 'actions_linux_slim', microsPerMinute: 2000 });
  });
  it('self-hosted is $0', () => {
    expect(priceRunner({ labels: ['self-hosted', 'linux'] }, ctx())).toMatchObject({ kind: 'self-hosted', microsPerMinute: 0 });
  });
  it('standard runners are free on public repos, larger runners are not', () => {
    expect(priceRunner({ labels: ['ubuntu-latest'] }, ctx({ isPublic: true }))).toMatchObject({ free: true, microsPerMinute: 0 });
    expect(priceRunner({ labels: ['big'] }, ctx({ isPublic: true, runnerMap: { big: 'linux_8_core' } }))).toMatchObject({
      free: false,
      microsPerMinute: 22000,
    });
  });
  it('runner_map takes a SKU, self-hosted or a custom rate; unknown labels are unpriced', () => {
    const map = { a: 'linux_16_core', b: 'self-hosted', c: 0.0035 };
    expect(priceRunner({ labels: ['a'] }, ctx({ runnerMap: map })).microsPerMinute).toBe(42000);
    expect(priceRunner({ labels: ['b'] }, ctx({ runnerMap: map })).kind).toBe('self-hosted');
    expect(priceRunner({ labels: ['c'] }, ctx({ runnerMap: map }))).toMatchObject({ kind: 'custom', microsPerMinute: 3500 });
    expect(priceRunner({ labels: ['mystery'] }, ctx())).toMatchObject({ kind: 'unknown', microsPerMinute: 0 });
    expect(priceRunner({ labels: [] }, ctx()).kind).toBe('unknown');
  });
  it('a future self-hosted fee is a one-line table change', () => {
    const table = { ...DEFAULT_PRICES, selfHosted: { rate: 0.002, note: '' } };
    expect(priceRunner({ labels: ['self-hosted'] }, ctx({ table })).microsPerMinute).toBe(toMicros(0.002));
  });
});
