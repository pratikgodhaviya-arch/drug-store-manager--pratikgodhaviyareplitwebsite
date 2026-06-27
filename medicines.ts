import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, medicinesTable } from "@workspace/db";
import {
  ListMedicinesResponse,
  GetMedicineParams,
  GetMedicineResponse,
  UpdateMedicineParams,
  UpdateMedicineResponse,
  DeleteMedicineParams,
  CreateMedicineBody,
  UpdateMedicineBody,
} from "@workspace/api-zod";

const router = Router();

function formatMedicine(m: typeof medicinesTable.$inferSelect) {
  return {
    id: m.id,
    name: m.name,
    company: m.company,
    category: m.category,
    createdAt: m.createdAt.toISOString(),
  };
}

router.get("/medicines", async (req, res): Promise<void> => {
  const medicines = await db.select().from(medicinesTable).orderBy(medicinesTable.name);
  res.json(ListMedicinesResponse.parse(medicines.map(formatMedicine)));
});

router.post("/medicines", async (req, res): Promise<void> => {
  const parsed = CreateMedicineBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [medicine] = await db.insert(medicinesTable).values({
    name: parsed.data.name,
    company: parsed.data.company,
    category: parsed.data.category,
  }).returning();
  res.status(201).json(GetMedicineResponse.parse(formatMedicine(medicine)));
});

router.get("/medicines/:id", async (req, res): Promise<void> => {
  const params = GetMedicineParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [medicine] = await db.select().from(medicinesTable).where(eq(medicinesTable.id, params.data.id));
  if (!medicine) {
    res.status(404).json({ error: "Medicine not found" });
    return;
  }
  res.json(GetMedicineResponse.parse(formatMedicine(medicine)));
});

router.patch("/medicines/:id", async (req, res): Promise<void> => {
  const params = UpdateMedicineParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateMedicineBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const updateData: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.company !== undefined) updateData.company = parsed.data.company;
  if (parsed.data.category !== undefined) updateData.category = parsed.data.category;

  const [medicine] = await db.update(medicinesTable).set(updateData).where(eq(medicinesTable.id, params.data.id)).returning();
  if (!medicine) {
    res.status(404).json({ error: "Medicine not found" });
    return;
  }
  res.json(UpdateMedicineResponse.parse(formatMedicine(medicine)));
});

router.delete("/medicines/:id", async (req, res): Promise<void> => {
  const params = DeleteMedicineParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [medicine] = await db.delete(medicinesTable).where(eq(medicinesTable.id, params.data.id)).returning();
  if (!medicine) {
    res.status(404).json({ error: "Medicine not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
