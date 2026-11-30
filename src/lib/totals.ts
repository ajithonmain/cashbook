import type { Transaction } from "./types";

export interface Totals {
  totalIn: number;
  totalOut: number;
  net: number;
}

export function totalsOf(transactions: Pick<Transaction, "type" | "amount">[]): Totals {
  let totalIn = 0;
  let totalOut = 0;
  for (const t of transactions) {
    if (t.type === "in") totalIn += t.amount;
    else totalOut += t.amount;
  }
  return { totalIn, totalOut, net: totalIn - totalOut };
}

export interface ModeBalances {
  cash: number;
  online: number;
  /** Entries saved without a payment mode; null when there are none. */
  unspecified: number | null;
}

/**
 * Splits the net balance by where the money is. "Cash" is the payment mode of that name; every other
 * mode (Online, Card, Bank Transfer, custom ones) is money that is not in hand, so it counts as online.
 * The three parts always add up to the net balance.
 */
export function modeBalancesOf(transactions: Pick<Transaction, "type" | "amount" | "paymentMode">[]): ModeBalances {
  let cash = 0;
  let online = 0;
  let unspecified: number | null = null;
  for (const t of transactions) {
    const signed = t.type === "in" ? t.amount : -t.amount;
    const mode = t.paymentMode.trim().toLowerCase();
    if (mode === "cash") cash += signed;
    else if (mode) online += signed;
    else unspecified = (unspecified ?? 0) + signed;
  }
  return { cash, online, unspecified };
}
