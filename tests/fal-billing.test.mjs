import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getFalBillingSummary,
  fetchFalSpendSince,
  jakartaMonthStartIso,
} from "../lib/fal/billing.ts";

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function fakeFetch(routes) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    for (const [match, handler] of routes) {
      if (url.includes(match)) return handler(url);
    }
    throw new Error(`unexpected url ${url}`);
  };
  return { impl, calls };
}

test("jakartaMonthStartIso pakai awal bulan WIB", () => {
  assert.equal(jakartaMonthStartIso(new Date("2026-12-12T03:44:00Z")), "2026-11-30T17:00:00Z");
  assert.equal(jakartaMonthStartIso(new Date("2026-11-30T18:00:00Z")), "2026-11-30T17:00:00Z");
  assert.equal(jakartaMonthStartIso(new Date("2026-11-30T16:59:59Z")), "2026-10-31T17:00:00Z");
  assert.equal(jakartaMonthStartIso(new Date("2026-01-01T05:00:00Z")), "2025-12-31T17:00:00Z");
});

test("tanpa FAL_ADMIN_KEY tidak memanggil fal.ai", async () => {
  const { impl, calls } = fakeFetch([]);
  assert.deepEqual(await getFalBillingSummary({ key: undefined, fetchImpl: impl }), { configured: false });
  assert.deepEqual(await getFalBillingSummary({ key: "   ", fetchImpl: impl }), { configured: false });
  assert.equal(calls.length, 0);
});

test("membaca saldo dan menjumlah pemakaian bulan ini", async () => {
  const { impl, calls } = fakeFetch([
    ["/account/billing", () => jsonResponse(200, { username: "deera", credits: { current_balance: 12.34, currency: "USD" } })],
    [
      "/models/billing-events",
      (url) =>
        url.includes("cursor=p2")
          ? jsonResponse(200, { billing_events: [{ cost_total: 0.15, cost_estimate_nano_usd: 150000000 }], next_cursor: null, has_more: false })
          : jsonResponse(200, {
              billing_events: [
                { cost_total: 0.045, cost_estimate_nano_usd: 45000000 },
                { cost_total: 1.2 },
              ],
              next_cursor: "p2",
              has_more: true,
            }),
    ],
  ]);

  const summary = await getFalBillingSummary({ key: "k-123", fetchImpl: impl, now: new Date("2026-12-12T03:44:00Z") });

  assert.equal(summary.configured, true);
  assert.equal(summary.balanceUsd, 12.34);
  assert.equal(summary.currency, "USD");
  assert.equal(summary.spentThisMonthUsd, 1.395);
  assert.equal(summary.spendIncomplete, false);
  assert.equal(summary.balanceError, null);
  assert.equal(summary.spendError, null);
  assert.equal(summary.monthStart, "2026-11-30T17:00:00Z");

  for (const c of calls) {
    assert.equal(c.init.headers.Authorization, "Key k-123");
    assert.equal(c.init.cache, "no-store");
  }
  const firstEvents = calls.find((c) => c.url.includes("billing-events"));
  assert.ok(firstEvents.url.includes("start=2026-11-30T17%3A00%3A00Z"));
  assert.ok(calls.some((c) => c.url.includes("expand=credits")));
});

test("kunci ditolak tetap mengembalikan pesan yang jelas", async () => {
  const { impl } = fakeFetch([
    ["/account/billing", () => jsonResponse(403, { error: { type: "authorization_error", message: "forbidden" } })],
    ["/models/billing-events", () => jsonResponse(401, { error: { type: "authorization_error", message: "no" } })],
  ]);
  const summary = await getFalBillingSummary({ key: "bad", fetchImpl: impl });
  assert.equal(summary.balanceUsd, null);
  assert.equal(summary.spentThisMonthUsd, null);
  assert.match(summary.balanceError, /BILLING/);
  assert.match(summary.spendError, /BILLING/);
});

test("saldo tetap tampil walau pemakaian gagal", async () => {
  const { impl } = fakeFetch([
    ["/account/billing", () => jsonResponse(200, { credits: { current_balance: 5, currency: "USD" } })],
    ["/models/billing-events", () => jsonResponse(500, { error: { type: "server_error", message: "boom" } })],
  ]);
  const summary = await getFalBillingSummary({ key: "k", fetchImpl: impl });
  assert.equal(summary.balanceUsd, 5);
  assert.equal(summary.spentThisMonthUsd, null);
  assert.equal(summary.spendError, "boom");
});

test("berhenti setelah batas halaman dan menandai belum lengkap", async () => {
  const { impl, calls } = fakeFetch([
    ["/models/billing-events", () => jsonResponse(200, { billing_events: [{ cost_estimate_nano_usd: 1000000000 }], next_cursor: "more" })],
  ]);
  const res = await fetchFalSpendSince("k", "2026-11-30T17:00:00Z", impl, 3);
  assert.deepEqual(res, { spentUsd: 3, incomplete: true });
  assert.equal(calls.length, 3);
});
