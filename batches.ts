import { Router } from "express";
import { eq, and, gt } from "drizzle-orm";
import { db, batchesTable, medicinesTable } from "@workspace/db";
import {
  ListBatchesResponse,
  ListBatchesQueryParams,
  GetBatchParams,
  GetBatchResponse,
  UpdateBatchParams,
  UpdateBatchResponse,
  DeleteBatchParams,
  CreateBatchBody,
  UpdateBatchBody,
} from "@workspace/api-zod";

const router = Router();

function formatBatch(batch: typeof batchesTable.$inferSelect, medicine: typeof medicinesTable.$inferSelect) {
  return {
    id: batch.id,
    batchNo: batch.batchNo,
    medicineId: batch.medicineId,
    medicineName: medicine.name,
    medicineCompany: medicine.company,
    quantity: Number(batch.quantity),
    mrp: Number(batch.mrp),
    purchasePrice: Number(batch.purchasePrice),
    expiryDate: batch.expiryDate,
    manufacturedDate: batch.manufacturedDate,
    createdAt: batch.createdAt.toISOString(),
  };
}

router.get("/batches", async (req, res): Promise<void> => {
  const params = ListBatchesQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const conditions = [];

  if (params.data.medicineId !== undefined) {
    conditions.push(eq(batchesTable.medicineId, params.data.medicineId));
  }
  if (params.data.availableOnly) {
    conditions.push(gt(batchesTable.quantity, "0"));
    conditions.push(gt(batchesTable.expiryDate, today));
  }

  const rows = await db
    .select()
    .from(batchesTable)
    .leftJoin(medicinesTable, eq(batchesTable.medicineId, medicinesTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(batchesTable.createdAt);

  const result = rows
    .filter(r => r.medicines !== null)
    .map(r => formatBatch(r.batches, r.medicines!));

  res.json(ListBatchesResponse.parse(result));
});

router.post("/batches", async (req, res): Promise<void> => {
  const parsed = CreateBatchBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [medicine] = await db.select().from(medicinesTable).where(eq(medicinesTable.id, parsed.data.medicineId));
  if (!medicine) {
    res.status(404).json({ error: "Medicine not found" });
    return;
  }

  // If a batch with the same medicine + batch number already exists, merge the
  // quantity into it instead of creating a duplicate entry.
  const [existing] = await db
    .select()
    .from(batchesTable)
    .where(and(eq(batchesTable.medicineId, parsed.data.medicineId), eq(batchesTable.batchNo, parsed.data.batchNo)));

  if (existing) {
    const mergedQuantity = Number(existing.quantity) + parsed.data.quantity;
    const [updated] = await db
      .update(batchesTable)
      .set({
        quantity: String(mergedQuantity),
        // Keep the latest pricing and dates provided by the user.
        mrp: String(parsed.data.mrp),
        purchasePrice: String(parsed.data.purchasePrice),
        expiryDate: parsed.data.expiryDate,
        manufacturedDate: parsed.data.manufacturedDate,
      })
      .where(eq(batchesTable.id, existing.id))
      .returning();

    res.status(200).json(GetBatchResponse.parse(formatBatch(updated, medicine)));
    return;
  }

  const [batch] = await db.insert(batchesTable).values({
    batchNo: parsed.data.batchNo,
    medicineId: parsed.data.medicineId,
    quantity: String(parsed.data.quantity),
    mrp: String(parsed.data.mrp),
    purchasePrice: String(parsed.data.purchasePrice),
    expiryDate: parsed.data.expiryDate,
    manufacturedDate: parsed.data.manufacturedDate,
  }).returning();

  res.status(201).json(GetBatchResponse.parse(formatBatch(batch, medicine)));
});

router.get("/batches/:id", async (req, res): Promise<void> => {
  const params = GetBatchParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [row] = await db
    .select()
    .from(batchesTable)
    .leftJoin(medicinesTable, eq(batchesTable.medicineId, medicinesTable.id))
    .where(eq(batchesTable.id, params.data.id));

  if (!row || !row.medicines) {
    res.status(404).json({ error: "Batch not found" });
    return;
  }

  res.json(GetBatchResponse.parse(formatBatch(row.batches, row.medicines)));
});

router.patch("/batches/:id", async (req, res): Promise<void> => {
  const params = UpdateBatchParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateBatchBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.quantity !== undefined) updateData.quantity = String(parsed.data.quantity);
  if (parsed.data.mrp !== undefined) updateData.mrp = String(parsed.data.mrp);
  if (parsed.data.purchasePrice !== undefined) updateData.purchasePrice = String(parsed.data.purchasePrice);
  if (parsed.data.expiryDate !== undefined) updateData.expiryDate = parsed.data.expiryDate;

  const [batch] = await db.update(batchesTable).set(updateData).where(eq(batchesTable.id, params.data.id)).returning();
  if (!batch) {
    res.status(404).json({ error: "Batch not found" });
    return;
  }

  const [medicine] = await db.select().from(medicinesTable).where(eq(medicinesTable.id, batch.medicineId));
  if (!medicine) {
    res.status(404).json({ error: "Medicine not found" });
    return;
  }

  res.json(UpdateBatchResponse.parse(formatBatch(batch, medicine)));
});

router.delete("/batches/:id", async (req, res): Promise<void> => {
  const params = DeleteBatchParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [batch] = await db.delete(batchesTable).where(eq(batchesTable.id, params.data.id)).returning();
  if (!batch) {
    res.status(404).json({ error: "Batch not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
