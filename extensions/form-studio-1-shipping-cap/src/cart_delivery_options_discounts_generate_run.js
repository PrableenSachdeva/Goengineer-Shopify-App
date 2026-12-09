// @ts-check
import { DeliveryDiscountSelectionStrategy } from "../generated/api";

/**
 * Shipping cap for Form Studio 1 orders shipping to Canada.
 *
 * Trigger: any cart line whose product carries the tag `form-studio-1-flat-ship`.
 * Scope:   delivery groups with a Canadian destination, priced in CAD.
 * Effect:  discounts each delivery option down to CAP_CAD (never below it).
 */

const CAP_CAD = 140;
const MESSAGE = "Form Studio 1 flat-rate shipping";

/**
 * @param {import("../generated/api").DeliveryInput} input
 * @returns {import("../generated/api").CartDeliveryOptionsDiscountsGenerateRunResult}
 */
export function cartDeliveryOptionsDiscountsGenerateRun(input) {
  const hasPrinter = input.cart.lines.some(
    (line) =>
      line.merchandise.__typename === "ProductVariant" &&
      line.merchandise.product.hasAnyTag === true
  );
  if (!hasPrinter) return { operations: [] };

  const candidates = [];

  for (const group of input.cart.deliveryGroups) {
    // deliveryAddress is null until the buyer enters one in checkout.
    if (group.deliveryAddress?.countryCode !== "CA") continue;

    for (const option of group.deliveryOptions) {
      // Guard: only cap when the rate is actually presented in CAD.
      if (option.cost.currencyCode !== "CAD") continue;

      const excess = Number(option.cost.amount) - CAP_CAD;
      if (!(excess > 0)) continue; // also skips NaN

      candidates.push({
        message: MESSAGE,
        targets: [{ deliveryOption: { handle: option.handle } }],
        value: { fixedAmount: { amount: excess.toFixed(2) } },
      });
    }
  }

  if (candidates.length === 0) return { operations: [] };

  return {
    operations: [
      {
        deliveryDiscountsAdd: {
          selectionStrategy: DeliveryDiscountSelectionStrategy.All,
          candidates,
        },
      },
    ],
  };
}
