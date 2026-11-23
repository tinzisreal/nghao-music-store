import test from "node:test";
import assert from "node:assert/strict";
import { app, createAdminToken, evaluateVoucher, readDb, recordVoucherUsage, writeDb } from "./index.js";

test("Voucher 1. evaluateVoucher calculates percent discount with maxDiscount cap", () => {
  const mockDb = {
    vouchers: [
      {
        id: "v1",
        code: "NOEL20",
        discountType: "percent",
        discountValue: 20,
        maxDiscount: 50000,
        minOrderAmount: 100000,
        maxUses: 10,
        usedCount: 2,
        active: true
      }
    ]
  };

  const res1 = evaluateVoucher(mockDb, " noel20 ", 200000);
  assert.equal(res1.valid, true);
  assert.equal(res1.discountAmount, 40000);
  assert.equal(res1.finalAmount, 160000);

  const res2 = evaluateVoucher(mockDb, "NOEL20", 500000);
  assert.equal(res2.valid, true);
  assert.equal(res2.discountAmount, 50000);
  assert.equal(res2.finalAmount, 450000);
});

test("Voucher 2. evaluateVoucher rejects inactive, expired, exhausted, and under-minimum vouchers", () => {
  const mockDb = {
    vouchers: [
      { id: "v_off", code: "OFF10", discountType: "percent", discountValue: 10, active: false },
      { id: "v_exp", code: "OLD10", discountType: "fixed", discountValue: 20000, expiresAt: "2020-01-01", active: true },
      { id: "v_max", code: "FULL5", discountType: "fixed", discountValue: 20000, maxUses: 5, usedCount: 5, active: true },
      { id: "v_min", code: "MIN300", discountType: "fixed", discountValue: 50000, minOrderAmount: 300000, active: true }
    ]
  };

  assert.equal(evaluateVoucher(mockDb, "OFF10", 200000).valid, false);
  assert.equal(evaluateVoucher(mockDb, "OLD10", 200000).valid, false);
  assert.equal(evaluateVoucher(mockDb, "FULL5", 200000).valid, false);
  assert.equal(evaluateVoucher(mockDb, "MIN300", 200000).valid, false);
  assert.equal(evaluateVoucher(mockDb, "MIN300", 300000).valid, true);
});

test("Voucher 3. recordVoucherUsage increments usedCount once per order", () => {
  const mockDb = {
    vouchers: [{ id: "v1", code: "XMAS50K", discountType: "fixed", discountValue: 50000, usedCount: 0, active: true }]
  };
  const order = { id: "ord_1", voucherCode: "XMAS50K", status: "paid" };

  assert.equal(recordVoucherUsage(mockDb, order), true);
  assert.equal(mockDb.vouchers[0].usedCount, 1);
  assert.equal(order.voucherUsageRecorded, true);

  // Calling again should not double-count
  assert.equal(recordVoucherUsage(mockDb, order), false);
  assert.equal(mockDb.vouchers[0].usedCount, 1);
});

test("Voucher 4. Admin voucher CRUD endpoints require auth and /vouchers/validate evaluates server-side", async () => {
  const server = app.listen(0);
  const port = server.address().port;
  const originalDbSnapshot = JSON.parse(JSON.stringify(readDb()));
  let createdId = "";

  try {
    const unauthRes = await fetch(`http://localhost:${port}/admin/vouchers`);
    assert.equal(unauthRes.status, 401);

    const db = readDb();
    const token = createAdminToken(db);
    const testCode = `TESTXMAS_${Date.now()}`;

    const createRes = await fetch(`http://localhost:${port}/admin/vouchers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        code: testCode,
        discountType: "fixed",
        discountValue: 30000,
        active: true
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    createdId = created.id;
    assert.equal(created.code, testCode);

    const validateRes = await fetch(`http://localhost:${port}/vouchers/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: testCode, amount: 150000 })
    });
    assert.equal(validateRes.status, 200);
    const validated = await validateRes.json();
    assert.equal(validated.valid, true);
    assert.equal(validated.discountAmount, 30000);
    assert.equal(validated.finalAmount, 120000);

    const delRes = await fetch(`http://localhost:${port}/admin/vouchers/${encodeURIComponent(createdId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(delRes.status, 204);
  } finally {
    await writeDb(originalDbSnapshot);
    server.close();
  }
});
