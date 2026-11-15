import { describe, it, expect } from "vitest";
import { parseProblemNumbers } from "../parse-problem-numbers";

describe("parseProblemNumbers", () => {
  it("handles empty or whitespace-only input", () => {
    expect(parseProblemNumbers("")).toEqual({
      validNumbers: [],
      invalidTokens: [],
      totalValid: 0,
    });
    expect(parseProblemNumbers("   \n\t  ")).toEqual({
      validNumbers: [],
      invalidTokens: [],
      totalValid: 0,
    });
  });

  it("parses single numbers with or without leading hash", () => {
    expect(parseProblemNumbers("15")).toEqual({
      validNumbers: [15],
      invalidTokens: [],
      totalValid: 1,
    });
    expect(parseProblemNumbers("#15")).toEqual({
      validNumbers: [15],
      invalidTokens: [],
      totalValid: 1,
    });
  });

  it("splits across commas, spaces, semicolons, and newlines", () => {
    const input = "1, 15; 200\n#3\r\n42   100";
    const res = parseProblemNumbers(input);
    expect(res.validNumbers).toEqual([1, 15, 200, 3, 42, 100]);
    expect(res.invalidTokens).toEqual([]);
    expect(res.totalValid).toBe(6);
  });

  it("removes duplicates while preserving the original order", () => {
    const input = "15, 1, 15, #1, 200, 1";
    const res = parseProblemNumbers(input);
    expect(res.validNumbers).toEqual([15, 1, 200]);
    expect(res.invalidTokens).toEqual([]);
    expect(res.totalValid).toBe(3);
  });

  it("collects invalid tokens separately without crashing", () => {
    const input = "1, abc, 0, -5, 15, 1-10, xyz, #200, 1000000";
    const res = parseProblemNumbers(input);
    expect(res.validNumbers).toEqual([1, 15, 200]);
    expect(res.invalidTokens).toEqual(["abc", "0", "-5", "1-10", "xyz", "1000000"]);
    expect(res.totalValid).toBe(3);
  });

  it("caps valid numbers at a maximum of 50", () => {
    // Generate 60 unique numbers: 1 to 60
    const numbers = Array.from({ length: 60 }, (_, i) => i + 1).join(", ");
    const res = parseProblemNumbers(numbers);
    expect(res.validNumbers.length).toBe(50);
    expect(res.validNumbers[0]).toBe(1);
    expect(res.validNumbers[49]).toBe(50);
    expect(res.totalValid).toBe(50);
  });
});
