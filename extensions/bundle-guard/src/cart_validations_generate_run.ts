import type {
  CartValidationsGenerateRunInput,
  CartValidationsGenerateRunResult,
} from "../generated/api";

export function cartValidationsGenerateRun(
  input: CartValidationsGenerateRunInput,
): CartValidationsGenerateRunResult {
  const lines = input.cart.lines;

  // A package is present if any line carries the APO marker or is a PKG- SKU
  const hasPackage = lines.some((line) => {
    const sku = line.merchandise.__typename === "ProductVariant"
      ? line.merchandise.sku ?? ""
      : "";
    return Boolean(line.packageMarker?.value) || sku.startsWith("PKG-");
  });

  const offending = lines.filter(
    (line) =>
      line.merchandise.__typename === "ProductVariant" &&
      line.merchandise.product.hasBundleTag &&
      !hasPackage,
  );

  // One cart-level error (a line-level target made Shopify show the message twice)
  const errors = offending.length
    ? [{
        message:
          "This product is only sold as part of a package. Please select a package on the product page.",
        target: "$.cart",
      }]
    : [];

  return {
    operations: [{ validationAdd: { errors } }],
  };
}
