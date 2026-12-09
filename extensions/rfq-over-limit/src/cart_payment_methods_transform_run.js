// @ts-check
/**
 * rfq-over-limit — payment customization Function
 *
 * Credit card approval limit (default $15,000):
 *   - total >= limit  -> hide every payment method except the RFQ manual method
 *                        and any method listed in alsoAllow (e.g. PURCHASE ORDER)
 *                        (no placements given, so express buttons — Shop Pay,
 *                        Apple Pay, PayPal — are hidden too)
 *   - total <  limit  -> hide only the RFQ manual method
 *   - B2B buyers (purchasing company) are skipped when skipB2B is true
 *   - if the RFQ method isn't found, nothing changes (never leave 0 methods)
 *
 * Config lives in the payment customization's metafield $app:rfq / config:
 * {
 *   "rfqMethodName": "Request a Quote",
 *   "thresholds": { "USD": 15000, "CAD": 15000 },
 *   "defaultThreshold": 15000,      // shop currency; converted for other currencies
 *   "skipB2B": true,
 *   "alsoAllow": ["PURCHASE ORDER"]   // name fragments kept visible over the limit
 * }
 *
 * @typedef {import("../generated/api").CartPaymentMethodsTransformRunInput} CartPaymentMethodsTransformRunInput
 * @typedef {import("../generated/api").CartPaymentMethodsTransformRunResult} CartPaymentMethodsTransformRunResult
 */

/** @type {CartPaymentMethodsTransformRunResult} */
const NO_CHANGES = { operations: [] };

const DEFAULTS = {
  rfqMethodName: "Request a Quote",
  thresholds: {},
  defaultThreshold: 15000,
  skipB2B: true,
  alsoAllow: [],
};

/**
 * @param {CartPaymentMethodsTransformRunInput} input
 * @returns {CartPaymentMethodsTransformRunResult}
 */
export function cartPaymentMethodsTransformRun(input) {
  const config = { ...DEFAULTS, ...(input.paymentCustomization?.metafield?.jsonValue ?? {}) };

  if (config.skipB2B && input.cart.buyerIdentity?.purchasingCompany) {
    return NO_CHANGES;
  }

  const rfqName = String(config.rfqMethodName).toLowerCase();
  const methods = input.paymentMethods ?? [];
  const rfq = methods.filter((m) => m.name.toLowerCase().includes(rfqName));
  if (rfq.length === 0) {
    return NO_CHANGES; // RFQ method not set up / not offered here — fail open
  }

  const total = Number(input.cart.cost.totalAmount.amount);
  const currency = input.cart.cost.totalAmount.currencyCode;
  const limit =
    config.thresholds?.[currency] != null
      ? Number(config.thresholds[currency])
      : Number(config.defaultThreshold) * Number(input.presentmentCurrencyRate ?? 1);

  const rfqIds = new Set(rfq.map((m) => m.id));
  const allowed = (Array.isArray(config.alsoAllow) ? config.alsoAllow : [])
    .map((n) => String(n).trim().toLowerCase())
    .filter(Boolean);
  const keepOverLimit = (m) =>
    rfqIds.has(m.id) || allowed.some((n) => m.name.toLowerCase().includes(n));
  const toHide =
    total >= limit
      ? methods.filter((m) => !keepOverLimit(m)) // over limit: RFQ (+ alsoAllow) only
      : rfq; // under limit: card etc. only

  return {
    operations: toHide.map((m) => ({ paymentMethodHide: { paymentMethodId: m.id } })),
  };
}
