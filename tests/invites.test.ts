import { describe, expect, it } from "vitest";
import { HttpError } from "../server/lib/http";
import { generateInviteCode, hashInviteCode, inviteHint, inviteStatus, type InviteRow } from "../server/lib/invites";
import type { Env } from "../server/lib/auth";
import { activeSetupCodes, matchesSetupCode } from "../server/lib/setupCode";
import { validateInvitePatch, validateNewInvite } from "../server/lib/validate";
import { describeHint, maskCode } from "../src/lib/admin";

const row: InviteRow = {
  id: "i1",
  hint: "ABCD",
  label: "",
  max_uses: 2,
  uses: 0,
  expires_at: 1000,
  revoked_at: null,
  created_at: 0,
};

describe("invite codes", () => {
  it("are grouped, unambiguous and unique", () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(generateInviteCode()).not.toBe(code);
  });

  it("hash the same however they are retyped", async () => {
    const expected = await hashInviteCode("AB10-CD11-EF00");
    expect(await hashInviteCode("ab10cd11ef00")).toBe(expected);
    expect(await hashInviteCode(" ABIO CDLI EFOO ")).toBe(expected);
    expect(await hashInviteCode("AB10-CD11-EF01")).not.toBe(expected);
  });
});

describe("invite status", () => {
  it("is active until a limit is reached", () => {
    expect(inviteStatus(row, 999)).toBe("active");
    expect(inviteStatus({ ...row, uses: 2 }, 999)).toBe("used");
    expect(inviteStatus(row, 1000)).toBe("expired");
    expect(inviteStatus({ ...row, revoked_at: 5 }, 999)).toBe("revoked");
  });

  it("treats null limits as unlimited", () => {
    expect(inviteStatus({ ...row, max_uses: null, expires_at: null, uses: 5000 }, 1e12)).toBe("active");
  });
});

describe("invite input", () => {
  it("defaults to one person for one week", () => {
    expect(validateNewInvite({})).toEqual({ label: "", maxUses: 1, expiresInDays: 7 });
  });

  it("accepts null for no limit and trims the label", () => {
    expect(validateNewInvite({ label: " Family ", maxUses: null, expiresInDays: null })).toEqual({
      label: "Family",
      maxUses: null,
      expiresInDays: null,
    });
  });

  it("rejects out-of-range values", () => {
    for (const bad of [{ maxUses: 0 }, { maxUses: 1001 }, { maxUses: 1.5 }, { maxUses: "2" }, { expiresInDays: 366 }, { label: "x".repeat(61) }]) {
      expect(() => validateNewInvite(bad)).toThrow(HttpError);
    }
  });

  it("keeps only the fields a patch names", () => {
    expect(validateInvitePatch({ id: "i1", revoked: true, uses: 0 })).toEqual({ id: "i1", revoked: true });
    expect(() => validateInvitePatch({ id: "i1" })).toThrow(HttpError);
    expect(() => validateInvitePatch({ revoked: true })).toThrow(HttpError);
  });
});

describe("setup code", () => {
  const env = (row: { code: string } | null | Error, secret?: string) =>
    ({
      INVITE_CODE: secret,
      DB: {
        prepare: () => ({
          first: async () => {
            if (row instanceof Error) throw row;
            return row;
          },
        }),
      },
    }) as unknown as Env;

  it("comes from the secret, matched exactly, until it is replaced", async () => {
    const setup = await activeSetupCodes(env(null, "Old-Code, second"));
    expect(setup).toEqual({ codes: ["Old-Code", "second"], replaced: false });
    expect(await matchesSetupCode(setup, "Old-Code")).toBe(true);
    expect(await matchesSetupCode(setup, "old-code")).toBe(false);
  });

  it("ignores the secret once replaced", async () => {
    const setup = await activeSetupCodes(env({ code: "AB10-CD11-EF00" }, "Old-Code"));
    expect(await matchesSetupCode(setup, "Old-Code")).toBe(false);
    expect(await matchesSetupCode(setup, "ab10cd11ef00")).toBe(true);
  });

  it("falls back to the secret only when the table is missing", async () => {
    const missing = env(new Error("D1_ERROR: no such table: setup_code"), "Old-Code");
    expect((await activeSetupCodes(missing)).codes).toEqual(["Old-Code"]);
    await expect(activeSetupCodes(env(new Error("D1_ERROR: network"), "Old-Code"))).rejects.toThrow("network");
  });
});

describe("masked codes", () => {
  it("show the first and last three characters", () => {
    expect(inviteHint("ABCD-EF12-WXYZ")).toBe("ABC***XYZ");
    expect(maskCode("abcdefgh1234")).toBe("abc***234");
  });

  it("show nothing of a short code", () => {
    expect(maskCode("abcd1234")).toBe("***");
  });

  it("keep older hints readable", () => {
    expect(describeHint("WXYZ")).toBe("***XYZ");
    expect(describeHint("ABC***XYZ")).toBe("ABC***XYZ");
  });
});
