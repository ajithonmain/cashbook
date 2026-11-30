import { describe, expect, it } from "vitest";
import { formatDateReport } from "../src/lib/format";
import { ledgerOf } from "../src/lib/report";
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

describe("ledgerOf", () => {
  it("orders oldest first and keeps a running balance that ends at the net", () => {
    const ledger = ledgerOf([entry("out", 300, "Cash", 2), entry("in", 500, "Cash", 1, 2), entry("in", 100, "Online", 1, 1)]);
    expect(ledger.rows.map((r) => [r.txn.amount, r.balance])).toEqual([
      [100, 100],
      [500, 600],
      [300, 300],
    ]);
    expect(ledger).toMatchObject({ totalIn: 600, totalOut: 300, net: 300 });
  });
});

describe("formatDateReport", () => {
  it("pads the day and uses three-letter months", () => {
    const ts = new Date(2026, 8, 3).getTime();
    expect(formatDateReport(ts)).toBe("03 Sep 26");
    expect(formatDateReport(ts, true)).toBe("03 Sep 2026");
  });
});
