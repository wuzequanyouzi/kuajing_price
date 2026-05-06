// ─── Price Text Parser ───────────────────────────────────────────────────────

/**
 * Parse price text from 1688 pages into a number.
 * Handles formats: "¥12.50", "¥ 1,234.56", "12.50-15.00" (takes first/lowest),
 * "起订价 ¥19.90", etc.
 *
 * @returns The parsed number, or null if no numeric value found.
 */
export function parsePriceText(text: string): number | null {
  if (!text) return null;

  // Remove ¥ sign, commas, and whitespace
  const cleaned = text.replace(/[¥,\s]/g, '');

  // Extract the first number (integer or decimal)
  const match = /(\d+\.?\d*)/.exec(cleaned);
  if (!match) return null;

  const num = parseFloat(match[1]);
  return isNaN(num) ? null : num;
}
