import { describe, expect, it } from "vitest";
import { countSourceLines } from "./source-lines-tree.ts";

function reference(data: Uint8Array): number {
  const text = Buffer.from(data).toString("utf8");
  return text ? text.split(/\r\n|\n|\r/).length - Number(/[\r\n]$/.test(text)) : 0;
}

describe("source line byte counting", () => {
  it("preserves empty, unterminated, CRLF, CR and LF line counts", () => {
    for (const text of ["", "x", "\n", "\r", "\r\n", "\r\r\n", "a\r\nb\nc\r", "é\u2028日本語"]) {
      const bytes = Buffer.from(text);
      expect(countSourceLines(bytes)).toBe(reference(bytes));
    }
  });

  it("matches decoded counting for every five-byte mixed input", () => {
    const alphabet = [10, 13, 65, 0, 255];
    for (let n = 0; n < 3125; n++) {
      const bytes = Uint8Array.from({ length: 5 }, (_, i) => alphabet[Math.floor(n / 5 ** i) % 5]!);
      expect(countSourceLines(bytes)).toBe(reference(bytes));
    }
  });

  it("counts only the selected blob in a batch", () => {
    const batch = Buffer.from("header\nfirst\r\nsecond\nnext header\n");
    const blob = batch.subarray(7, 20);
    expect(countSourceLines(blob)).toBe(2);
  });
});
