import { describe, it, expect } from 'bun:test';
import { parsePriceText } from '../entrypoints/price-converter.content/priceUtils';

describe('parsePriceText', () => {
  it('parses simple price "¥12.50"', () => {
    expect(parsePriceText('¥12.50')).toBe(12.5);
  });

  it('parses price with space "¥ 12.50"', () => {
    expect(parsePriceText('¥ 12.50')).toBe(12.5);
  });

  it('parses price with commas "¥1,234.56"', () => {
    expect(parsePriceText('¥1,234.56')).toBe(1234.56);
  });

  it('parses price range "12.50-15.00" (takes first)', () => {
    expect(parsePriceText('12.50-15.00')).toBe(12.5);
  });

  it('parses price with prefix "起订价 ¥19.90"', () => {
    expect(parsePriceText('起订价 ¥19.90')).toBe(19.9);
  });

  it('returns null for empty string', () => {
    expect(parsePriceText('')).toBeNull();
  });

  it('returns null for non-numeric text', () => {
    expect(parsePriceText('abc')).toBeNull();
    expect(parsePriceText('¥')).toBeNull();
  });

  it('parses integer price "¥100"', () => {
    expect(parsePriceText('¥100')).toBe(100);
  });

  it('parses price with multiple decimal digits "¥12.345"', () => {
    expect(parsePriceText('¥12.345')).toBeCloseTo(12.345, 3);
  });
});
