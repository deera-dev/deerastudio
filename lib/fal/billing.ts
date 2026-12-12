// Saldo kredit & pemakaian asli dari fal.ai (Platform API resmi), supaya
// dashboard tidak hanya bergantung pada estimasi di ai_cost_log.
// Server-only: dipanggil dari app/api/fal-billing/route.ts. Butuh key
// fal.ai dengan preset BILLING (env FAL_ADMIN_KEY), terpisah dari FAL_KEY.
// Docs: https://fal.ai/docs/platform-apis/v1/account/billing
//       https://fal.ai/docs/platform-apis/v1/models/billing-events
// File ini sengaja tanpa import supaya bisa dites langsung dengan node:test.

export const FAL_PLATFORM_API = "https://api.fal.ai/v1";

const MAX_EVENT_PAGES = 10;
const EVENTS_PAGE_LIMIT = 10000;
const NANO_PER_USD = 1_000_000_000;
const JAKARTA_OFFSET_HOURS = 7;

type FetchLike = (input: string, init?: { headers?: Record<string, string>; cache?: "no-store" }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

export type FalBillingSummary =
  | { configured: false }
  | {
      configured: true;
      balanceUsd: number | null;
      currency: string | null;
      spentThisMonthUsd: number | null;
      monthStart: string;
      balanceError: string | null;
      spendError: string | null;
      spendIncomplete: boolean;
    };

export class FalApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Awal bulan berjalan menurut WIB (UTC+7, tanpa DST), dalam format ISO UTC.
export function jakartaMonthStartIso(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + JAKARTA_OFFSET_HOURS * 3600_000);
  const startUtcMs = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), 1) - JAKARTA_OFFSET_HOURS * 3600_000;
  return new Date(startUtcMs).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function readErrorMessage(body: unknown): string | null {
  if (body && typeof body === "object" && "error" in body) {
    const err = (body as { error: unknown }).error;
    if (err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string") {
      return (err as { message: string }).message;
    }
    if (typeof err === "string") return err;
  }
  return null;
}

async function falGet(url: string, key: string, fetchImpl: FetchLike): Promise<unknown> {
  const res = await fetchImpl(url, { headers: { Authorization: `Key ${key}` }, cache: "no-store" });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new FalApiError(res.status, readErrorMessage(body) ?? `fal.ai menolak permintaan (HTTP ${res.status})`);
  }
  return body;
}

export async function fetchFalCreditBalance(
  key: string,
  fetchImpl: FetchLike
): Promise<{ balanceUsd: number; currency: string }> {
  const body = (await falGet(`${FAL_PLATFORM_API}/account/billing?expand=credits`, key, fetchImpl)) as {
    credits?: { current_balance?: unknown; currency?: unknown };
  } | null;
  const credits = body?.credits;
  if (!credits || typeof credits.current_balance !== "number") {
    throw new Error("Respons fal.ai tidak berisi saldo kredit");
  }
  return {
    balanceUsd: credits.current_balance,
    currency: typeof credits.currency === "string" ? credits.currency : "USD",
  };
}

type BillingEvent = { cost_total?: unknown; cost_estimate_nano_usd?: unknown };

function eventCostNano(e: BillingEvent): number {
  if (typeof e.cost_estimate_nano_usd === "number") return e.cost_estimate_nano_usd;
  if (typeof e.cost_total === "number") return Math.round(e.cost_total * NANO_PER_USD);
  return 0;
}

// Jumlah cost_total semua billing event sejak `startIso` (dihitung dalam
// nano USD supaya tidak ada galat pembulatan saat menjumlah ribuan baris).
export async function fetchFalSpendSince(
  key: string,
  startIso: string,
  fetchImpl: FetchLike,
  maxPages: number = MAX_EVENT_PAGES
): Promise<{ spentUsd: number; incomplete: boolean }> {
  let totalNano = 0;
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({ start: startIso, limit: String(EVENTS_PAGE_LIMIT) });
    if (cursor) params.set("cursor", cursor);
    const body = (await falGet(`${FAL_PLATFORM_API}/models/billing-events?${params}`, key, fetchImpl)) as {
      billing_events?: BillingEvent[];
      next_cursor?: string | null;
    } | null;
    for (const e of body?.billing_events ?? []) totalNano += eventCostNano(e);
    cursor = body?.next_cursor ?? null;
    if (!cursor) return { spentUsd: totalNano / NANO_PER_USD, incomplete: false };
  }
  return { spentUsd: totalNano / NANO_PER_USD, incomplete: true };
}

function friendlyError(err: unknown): string {
  if (err instanceof FalApiError && (err.status === 401 || err.status === 403)) {
    return "Kunci fal.ai ditolak. Pastikan FAL_ADMIN_KEY memakai key dengan preset BILLING.";
  }
  if (err instanceof FalApiError && err.status === 429) {
    return "fal.ai sedang membatasi permintaan. Coba lagi sebentar lagi.";
  }
  if (err instanceof Error && err.message) return err.message;
  return "Gagal membaca data dari fal.ai";
}

export async function getFalBillingSummary(opts: {
  key: string | undefined;
  fetchImpl: FetchLike;
  now?: Date;
}): Promise<FalBillingSummary> {
  const key = opts.key?.trim();
  if (!key) return { configured: false };

  const monthStart = jakartaMonthStartIso(opts.now);
  const [balanceRes, spendRes] = await Promise.allSettled([
    fetchFalCreditBalance(key, opts.fetchImpl),
    fetchFalSpendSince(key, monthStart, opts.fetchImpl),
  ]);

  return {
    configured: true,
    balanceUsd: balanceRes.status === "fulfilled" ? balanceRes.value.balanceUsd : null,
    currency: balanceRes.status === "fulfilled" ? balanceRes.value.currency : null,
    balanceError: balanceRes.status === "rejected" ? friendlyError(balanceRes.reason) : null,
    spentThisMonthUsd: spendRes.status === "fulfilled" ? spendRes.value.spentUsd : null,
    spendIncomplete: spendRes.status === "fulfilled" ? spendRes.value.incomplete : false,
    spendError: spendRes.status === "rejected" ? friendlyError(spendRes.reason) : null,
    monthStart,
  };
}
