import { describe, expect, it } from "vitest";
import { HttpError } from "../server/lib/http";
import { base32Decode, matchTotp, totpAt, TOTP_STEP_MS } from "../server/lib/totp";
import { validateAdminLogin } from "../server/lib/validate";

// The RFC 6238 SHA-1 test secret "12345678901234567890" in base32. Expected values are the last six digits
// of the RFC's eight digit table.
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("totp", () => {
  it("decodes base32, ignoring case and spaces", () => {
    expect(new TextDecoder().decode(base32Decode(SECRET))).toBe("12345678901234567890");
    expect(base32Decode("gezd gnbv")).toEqual(base32Decode("GEZDGNBV"));
    expect(() => base32Decode("0189")).toThrow();
  });

  it("matches the RFC 6238 vectors", async () => {
    const vectors: [number, string][] = [
      [59, "287082"],
      [1111111109, "081804"],
      [1111111111, "050471"],
      [1234567890, "005924"],
      [2000000000, "279037"],
      [20000000000, "353130"],
    ];
    for (const [seconds, code] of vectors) {
      expect(await totpAt(base32Decode(SECRET), Math.floor((seconds * 1000) / TOTP_STEP_MS))).toBe(code);
    }
  });

  it("accepts one step of drift either way and nothing further", async () => {
    const now = 1111111111 * 1000;
    const step = Math.floor(now / TOTP_STEP_MS);
    const key = base32Decode(SECRET);
    for (const drift of [-1, 0, 1]) {
      expect(await matchTotp(SECRET, await totpAt(key, step + drift), now)).toBe(step + drift);
    }
    expect(await matchTotp(SECRET, await totpAt(key, step - 2), now)).toBeNull();
    expect(await matchTotp(SECRET, await totpAt(key, step + 2), now)).toBeNull();
  });
});

describe("admin login input", () => {
  it("trims the password and accepts a spaced code", () => {
    expect(validateAdminLogin({ password: " abc ", code: "123 456" })).toEqual({ password: "abc", code: "123456" });
  });

  it("rejects missing or malformed values", () => {
    for (const bad of [null, {}, { password: "abc" }, { password: "abc", code: "12345" }, { password: "abc", code: "abcdef" }, { password: "x".repeat(129), code: "123456" }]) {
      expect(() => validateAdminLogin(bad)).toThrow(HttpError);
    }
  });
});
