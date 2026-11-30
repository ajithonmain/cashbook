import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { Transaction } from "./types";
import { formatAmount, formatDateHeading, formatDateReport, formatTime } from "./format";
import { ledgerOf, type SummaryRow } from "./report";

function rows(transactions: Transaction[]) {
  return transactions
    .slice()
    .sort((a, b) => a.occurredAt - b.occurredAt)
    .map((t) => ({
      date: `${formatDateHeading(t.occurredAt)} ${formatTime(t.occurredAt)}`,
      type: t.type === "in" ? "Cash In" : "Cash Out",
      category: t.category,
      party: t.party,
      paymentMode: t.paymentMode,
      remarks: t.remarks,
      amount: t.amount,
    }));
}

export function exportCSV(bookName: string, transactions: Transaction[]): void {
  const data = rows(transactions);
  const header = ["Date", "Type", "Category", "Party", "Payment Mode", "Remarks", "Amount"];
  const lines = [
    header.join(","),
    ...data.map((r) =>
      [r.date, r.type, r.category, r.party, r.paymentMode, r.remarks, r.amount]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, `${bookName.replace(/\s+/g, "_")}.csv`);
}

type Rgb = [number, number, number];

const INK: Rgb = [0, 0, 0];
const MUTED: Rgb = [102, 102, 102];
const LINE: Rgb = [207, 207, 207];
const TINT: Rgb = [242, 244, 253];
const GREEN: Rgb = [56, 133, 96];
const RED: Rgb = [187, 67, 63];
/** Page margin in points; every block spans the width between the margins. */
const MARGIN = 33;
const COLUMNS = ["Date", "Remark", "Party", "Category", "Mode", "Cash in", "Cash out", "Balance"];
const CASH_IN = 5;
const CASH_OUT = 6;

/** The all-entries report: duration, totals, then a ledger with a running balance. Landscape A4. */
export function buildLedgerPDF(bookName: string, transactions: Transaction[]): jsPDF {
  const { rows, totalIn, totalOut, net } = ledgerOf(transactions);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const width = doc.internal.pageSize.getWidth() - MARGIN * 2;
  const first = rows[0]?.txn.occurredAt;
  const last = rows[rows.length - 1]?.txn.occurredAt;

  const write = (text: string, x: number, y: number, size: number, bold = false, color: Rgb = INK) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(text, x, y);
  };

  write(bookName, MARGIN, 44, 13, true);

  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.75);
  doc.rect(MARGIN, 62, width, 32);
  write("Duration:", MARGIN + 9, 82, 10.5, true);
  const duration =
    first === undefined || last === undefined ? "No entries" : `${formatDateReport(first, true)} - ${formatDateReport(last, true)}`;
  write(duration, MARGIN + 63, 82, 10.5);

  const boxes: [string, number, Rgb][] = [
    ["Total Cash in", totalIn, GREEN],
    ["Total Cash out", totalOut, RED],
    ["Final Balance", net, INK],
  ];
  const boxWidth = width / boxes.length;
  boxes.forEach(([label, value, color], i) => {
    const x = MARGIN + boxWidth * i;
    doc.rect(x, 112, boxWidth, 62);
    write(label, x + 7, 133, 10.5, false, MUTED);
    write(formatAmount(value), x + 7, 157, 11.5, true, color);
  });

  write(`Total No. of entries: ${rows.length}`, MARGIN, 207, 10.5);

  autoTable(doc, {
    startY: 218,
    margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
    theme: "grid",
    head: [COLUMNS],
    body: rows.map(({ txn, balance }) => [
      formatDateReport(txn.occurredAt),
      txn.remarks,
      txn.party,
      txn.category,
      txn.paymentMode,
      txn.type === "in" ? formatAmount(txn.amount) : "",
      txn.type === "out" ? formatAmount(txn.amount) : "",
      formatAmount(balance),
    ]),
    foot:
      last === undefined
        ? undefined
        : [[formatDateReport(last), "Final Balance", "", "", "", "", "", { content: formatAmount(net), styles: { halign: "right" } }]],
    showHead: "everyPage",
    showFoot: "lastPage",
    rowPageBreak: "avoid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: { top: 7, right: 5.5, bottom: 7, left: 5.5 },
      lineColor: LINE,
      lineWidth: 0.5,
      textColor: INK,
      overflow: "linebreak",
      valign: "top",
    },
    headStyles: { fillColor: TINT, textColor: INK, fontStyle: "bold", fontSize: 9, lineColor: LINE, lineWidth: 0.5 },
    footStyles: { fillColor: TINT, textColor: INK, fontStyle: "bold", lineColor: LINE, lineWidth: 0.5 },
    columnStyles: Object.fromEntries(COLUMNS.map((_, i) => [i, { cellWidth: width / COLUMNS.length }])),
    didParseCell: (cell) => {
      if (cell.section !== "body") return;
      if (cell.column.index !== CASH_IN && cell.column.index !== CASH_OUT) return;
      cell.cell.styles.fontStyle = "bold";
      cell.cell.styles.textColor = cell.column.index === CASH_IN ? GREEN : RED;
    },
  });

  return doc;
}

export function exportPDF(bookName: string, transactions: Transaction[]): void {
  buildLedgerPDF(bookName, transactions).save(`${bookName.replace(/\s+/g, "_")}.pdf`);
}

export function exportSummaryCSV(bookName: string, reportTitle: string, rows: SummaryRow[]): void {
  const header = ["Label", "Total In", "Total Out", "Net"];
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [r.label, r.totalIn, r.totalOut, r.totalIn - r.totalOut].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, `${bookName.replace(/\s+/g, "_")}_${reportTitle.replace(/\s+/g, "_")}.csv`);
}

export function exportSummaryPDF(bookName: string, reportTitle: string, rows: SummaryRow[]): void {
  const totalIn = rows.reduce((s, r) => s + r.totalIn, 0);
  const totalOut = rows.reduce((s, r) => s + r.totalOut, 0);

  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(`${bookName} – ${reportTitle}`, 14, 16);
  doc.setFontSize(10);
  doc.text(
    `Total In: Rs ${formatAmount(totalIn)}   Total Out: Rs ${formatAmount(totalOut)}   Net: Rs ${formatAmount(totalIn - totalOut)}`,
    14,
    23
  );

  autoTable(doc, {
    startY: 28,
    head: [["", "Total In", "Total Out", "Net"]],
    body: rows.map((r) => [r.label, formatAmount(r.totalIn), formatAmount(r.totalOut), formatAmount(r.totalIn - r.totalOut)]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [91, 77, 227] },
  });

  doc.save(`${bookName.replace(/\s+/g, "_")}_${reportTitle.replace(/\s+/g, "_")}.pdf`);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
