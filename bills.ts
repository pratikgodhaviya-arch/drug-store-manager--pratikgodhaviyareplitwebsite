import { Router } from "express";
import { eq, sql, and, gte, lt } from "drizzle-orm";
import { db, billsTable, batchesTable } from "@workspace/db";
import type { BillItemRecord } from "@workspace/db";
import {
  ListBillsResponse,
  GetBillParams,
  GetBillResponse,
  CreateBillBody,
} from "@workspace/api-zod";

const router = Router();

function formatBill(bill: typeof billsTable.$inferSelect) {
  return {
    id: bill.id,
    opdNo: bill.opdNo,
    patientName: bill.patientName,
    age: bill.age,
    sex: bill.sex,
    department: bill.department,
    address: bill.address ?? null,
    mobile: bill.mobile ?? null,
    isFollowUp: bill.isFollowUp,
    date: bill.date.toISOString(),
    items: bill.items as BillItemRecord[],
  };
}

router.get("/bills", async (req, res): Promise<void> => {
  const { date } = req.query;
  let bills;
  if (date && typeof date === "string") {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    bills = await db.select().from(billsTable)
      .where(and(gte(billsTable.date, start), lt(billsTable.date, end)))
      .orderBy(billsTable.date);
  } else {
    bills = await db.select().from(billsTable).orderBy(billsTable.date);
  }
  res.json(ListBillsResponse.parse(bills.map(formatBill)));
});

router.post("/bills", async (req, res): Promise<void> => {
  const parsed = CreateBillBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { opdNo, patientName, age, sex, department, address, mobile, date, items } = parsed.data;

  // Optional back-dated entry. If a date is provided, use it (preserve current
  // time-of-day so ordering stays sensible); otherwise default to now.
  let entryDate: Date | undefined;
  if (date) {
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      res.status(400).json({ error: `Invalid date: ${date}` });
      return;
    }
    const now = new Date();
    parsedDate.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
    entryDate = parsedDate;
  }

  // If this OPD number was used before, this is a returning/follow-up patient.
  // We allow the entry and mark it as a follow-up rather than rejecting it.
  const [existing] = await db.select().from(billsTable).where(eq(billsTable.opdNo, opdNo));
  const isFollowUp = !!existing;

  // Validate stock availability
  for (const item of items) {
    const [batch] = await db.select().from(batchesTable).where(eq(batchesTable.id, item.batchId));
    if (!batch) {
      res.status(400).json({ error: `Batch ${item.batchId} not found` });
      return;
    }
    const available = Number(batch.quantity);
    if (available < item.quantity) {
      res.status(400).json({ error: `Insufficient stock for batch ${batch.batchNo}. Available: ${available}` });
      return;
    }
  }

  // Create the bill
  const [bill] = await db.insert(billsTable).values({
    opdNo,
    patientName,
    age,
    sex,
    department,
    address: address ?? null,
    mobile: mobile ?? null,
    isFollowUp,
    ...(entryDate ? { date: entryDate } : {}),
    items: items as BillItemRecord[],
  }).returning();

  // Deduct stock from batches
  for (const item of items) {
    await db
      .update(batchesTable)
      .set({ quantity: sql`quantity - ${item.quantity}` })
      .where(eq(batchesTable.id, item.batchId));
  }

  res.status(201).json(GetBillResponse.parse(formatBill(bill)));
});

router.get("/bills/:id", async (req, res): Promise<void> => {
  const params = GetBillParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [bill] = await db.select().from(billsTable).where(eq(billsTable.id, params.data.id));
  if (!bill) {
    res.status(404).json({ error: "Bill not found" });
    return;
  }

  res.json(GetBillResponse.parse(formatBill(bill)));
});

export default router;
