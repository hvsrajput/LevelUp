// =============================================================================
// Parse Problem Numbers: Pure parser for multi-number LeetCode imports
// =============================================================================

export interface ParseProblemNumbersResult {
  validNumbers: number[];
  invalidTokens: string[];
  totalValid: number;
}

/**
 * Parses user input containing one or more LeetCode question numbers.
 * - Splits on commas, whitespace, semicolons, and newlines.
 * - Accepts an optional leading "#" (e.g. "#15").
 * - Valid token: 1 to 5 digits, integer greater than 0.
 * - Removes duplicates, keeps original order, maximum 50 numbers.
 * - Collects invalid tokens separately (no ranges allowed).
 */
export function parseProblemNumbers(input: string): ParseProblemNumbersResult {
  if (!input || typeof input !== "string" || !input.trim()) {
    return {
      validNumbers: [],
      invalidTokens: [],
      totalValid: 0,
    };
  }

  // Split on commas, semicolons, whitespace, and newlines
  const rawTokens = input.split(/[,;\s\n\r]+/).filter(Boolean);

  const validNumbers: number[] = [];
  const seenNumbers = new Set<number>();
  const invalidTokens: string[] = [];

  for (const rawToken of rawTokens) {
    const trimmed = rawToken.trim();
    if (!trimmed) continue;

    // Strip optional leading "#"
    const cleaned = trimmed.startsWith("#") ? trimmed.slice(1).trim() : trimmed;

    // A valid token must be 1 to 5 digits, non-negative, non-zero
    if (/^\d{1,5}$/.test(cleaned)) {
      const num = parseInt(cleaned, 10);
      if (num > 0 && num <= 99999) {
        if (!seenNumbers.has(num)) {
          if (validNumbers.length < 50) {
            seenNumbers.add(num);
            validNumbers.push(num);
          }
        }
        continue;
      }
    }

    // Token is invalid (e.g. "abc", "0", "-5", "1-10", "1000000")
    invalidTokens.push(trimmed);
  }

  return {
    validNumbers,
    invalidTokens,
    totalValid: validNumbers.length,
  };
}
