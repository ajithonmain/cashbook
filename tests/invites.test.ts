import { describe, expect, it } from "vitest";
import { HttpError } from "../server/lib/http";
import { generateInviteCode, hashInviteCode, inviteStatus, type InviteRow } from "../server/lib/invites";
import { validateInvitePatch, validateNewInvite } from "../server/lib/validate";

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
