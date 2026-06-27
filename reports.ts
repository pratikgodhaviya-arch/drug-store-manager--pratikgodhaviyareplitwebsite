import { Router } from "express";
import { eq, lte, sql } from "drizzle-orm";
import { db, batchesTable, medicinesTable, billsTable } from "@workspace/db";
import {
  GetStockReportResponse,
  GetExpiryReportResponse,
  GetOpdReportResponse,
  GetOpdReportQueryParams,
  GetDashboardResponse,
} from "@workspace/api-zod";

const router = Router();

function getDaysToExpiry(expiryDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  return Math.floor((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getExpiryStatus(daysToExpiry: number): string {
  if (daysToExpiry < 0) return "Expired";
  if (daysToExpiry <= 30) return "Expiring Soon";
  return "Good";
}

router.get("/reports/stock", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(batchesTable)
    .leftJoin(medicinesTable, eq(batchesTable.medicineId, medicinesTable.id))
    .orderBy(batchesTable.expiryDate);

  const result = rows
    .filter(r => r.medicines !== null)
    .map(r => {
      const daysToExpiry = getDaysToExpiry(r.batches.expiryDate);
      return {
        batchId: r.batches.id,
        batchNo: r.batches.batchNo,
        medicineId: r.batches.medicineId,
        medicineName: r.medicines!.name,
        company: r.medicines!.company,
        category: r.medicines!.category,
        quantity: Number(r.batches.quantity),
        mrp: Number(r.batches.mrp),
        expiryDate: r.batches.expiryDate,
        status: getExpiryStatus(daysToExpiry),
        daysToExpiry,
      };
    });

  res.json(GetStockReportResponse.parse(result));
});

router.get("/reports/expiry", async (req, res): Promise<void> => {
  const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const rows = await db
    .select()
    .from(batchesTable)
    .leftJoin(medicinesTable, eq(batchesTable.medicineId, medicinesTable.id))
    .where(lte(batchesTable.expiryDate, thirtyDaysLater))
    .orderBy(batchesTable.expiryDate);

  const result = rows
    .filter(r => r.medicines !== null)
    .map(r => {
      const daysLeft = getDaysToExpiry(r.batches.expiryDate);
      return {
        batchId: r.batches.id,
        batchNo: r.batches.batchNo,
        medicineId: r.batches.medicineId,
        medicineName: r.medicines!.name,
        quantity: Number(r.batches.quantity),
        expiryDate: r.batches.expiryDate,
        daysLeft,
        status: getExpiryStatus(daysLeft),
      };
    });

  res.json(GetExpiryReportResponse.parse(result));
});

router.get("/reports/opd", async (req, res): Promise<void> => {
  const qParams = GetOpdReportQueryParams.safeParse(req.query);
  if (!qParams.success) {
    res.status(400).json({ error: qParams.error.message });
    return;
  }

  const bills = await db.select().from(billsTable).orderBy(billsTable.date);

  let filtered = bills;
  if (qParams.data.from) {
    filtered = filtered.filter(b => b.date.toISOString().slice(0, 10) >= qParams.data.from!);
  }
  if (qParams.data.to) {
    filtered = filtered.filter(b => b.date.toISOString().slice(0, 10) <= qParams.data.to!);
  }

  const result = filtered.map(b => ({
    billId: b.id,
    opdNo: b.opdNo,
    date: b.date.toISOString(),
    patientName: b.patientName,
    age: b.age,
    sex: b.sex,
    department: b.department,
    itemCount: (b.items as any[]).length,
  }));

  res.json(GetOpdReportResponse.parse(result));
});

router.get("/dashboard", async (req, res): Promise<void> => {
  const today = new Date().toISOString().slice(0, 10);
  const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [medicineCount] = await db.select({ count: sql<number>`count(*)` }).from(medicinesTable);
  const [batchCount] = await db.select({ count: sql<number>`count(*)` }).from(batchesTable);

  const allBills = await db.select().from(billsTable);
  const todayBills = allBills.filter(b => b.date.toISOString().slice(0, 10) === today);

  const allBatches = await db.select().from(batchesTable);
  const expiringIn30Days = allBatches.filter(b => {
    return b.expiryDate >= today && b.expiryDate <= thirtyDaysLater;
  }).length;

  const lowStockCount = allBatches.filter(b => Number(b.quantity) > 0 && Number(b.quantity) <= 10).length;

  res.json(GetDashboardResponse.parse({
    totalMedicines: Number(medicineCount.count),
    totalBatches: Number(batchCount.count),
    todayOpds: todayBills.length,
    expiringIn30Days,
    totalBillsToday: todayBills.length,
    lowStockCount,
  }));
});

export default router;
