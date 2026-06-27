import { Router } from "express";
import { eq, sql } from "drizzle-orm";
import { db, receiptsTable, billsTable } from "@workspace/db";
import {
  ListReceiptsResponse,
  CreateReceiptBody,
} from "@workspace/api-zod";

const router = Router();

router.get("/receipts", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(receiptsTable)
    .leftJoin(billsTable, eq(receiptsTable.billId, billsTable.id))
    .orderBy(receiptsTable.date);

  const result = rows.map(r => ({
    id: r.receipts.id,
    receiptNo: r.receipts.receiptNo,
    billId: r.receipts.billId,
    billNo: r.bills?.billNo ?? "",
    amountPaid: Number(r.receipts.amountPaid),
    paymentMode: r.receipts.paymentMode,
    date: r.receipts.date.toISOString(),
  }));

  res.json(ListReceiptsResponse.parse(result));
});

router.post("/receipts", async (req, res): Promise<void> => {
  const parsed = CreateReceiptBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [bill] = await db.select().from(billsTable).where(eq(billsTable.id, parsed.data.billId));
  if (!bill) {
    res.status(404).json({ error: "Bill not found" });
    return;
  }

  const countResult = await db.select({ count: sql<number>`count(*)` }).from(receiptsTable);
  const receiptCount = Number(countResult[0].count) + 1;
  const receiptNo = `REC${String(receiptCount).padStart(6, "0")}`;

  const [receipt] = await db.insert(receiptsTable).values({
    receiptNo,
    billId: parsed.data.billId,
    amountPaid: String(parsed.data.amountPaid),
    paymentMode: parsed.data.paymentMode,
  }).returning();

  res.status(201).json({
    id: receipt.id,
    receiptNo: receipt.receiptNo,
    billId: receipt.billId,
    billNo: bill.billNo,
    amountPaid: Number(receipt.amountPaid),
    paymentMode: receipt.paymentMode,
    date: receipt.date.toISOString(),
  });
});

export default router;
