import { describe, expect, it } from "vitest";
import { countWord } from "./useAscendData";

describe("countWord (hero project count)", () => {
  it.each([
    [1, "Satu"],
    [3, "Tiga"],
    [4, "Empat"],
    [10, "Sepuluh"],
    [11, "Sebelas"],
    [12, "Dua belas"],
    [20, "Dua puluh"],
    [21, "Dua puluh satu"],
    [100, "Seratus"],
    [123, "Seratus dua puluh tiga"],
  ])("%i → %s", (n, w) => {
    expect(countWord(n)).toBe(w);
  });
});
