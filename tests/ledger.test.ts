import { describe, expect, it } from "vitest";
import { modeBalancesOf } from "../src/lib/totals";
import type { Transaction } from "../src/lib/types";

function entry(type: "in" | "out", amount: number, paymentMode: string, occurredAt = 0, createdAt = 0): Transaction {
  return {
    id: `${type}-${amount}-${occurredAt}-${createdAt}`,
    bookId: "b",
    type,
    amount,
    category: "",
    party: "",
    paymentMode,
    remarks: "",
    occurredAt,
    createdAt,
    updatedAt: 0,
  };
}

describe("modeBalancesOf", () => {
  it("counts Cash as cash and every other named mode as online", () => {
    const balances = modeBalancesOf([
      entry("in", 500, "Cash"),
      entry("out", 200, " cash "),
      entry("in", 900, "Online"),
      entry("out", 100, "Bank Transfer"),
      entry("in", 50, "UPI"),
    ]);
    expect(balances).toEqual({ cash: 300, online: 850, unspecified: null });
  });

  it("reports entries without a mode separately, even when they cancel out", () => {
    expect(modeBalancesOf([entry("in", 70, ""), entry("out", 70, "")])).toEqual({ cash: 0, online: 0, unspecified: 0 });
  });
});
