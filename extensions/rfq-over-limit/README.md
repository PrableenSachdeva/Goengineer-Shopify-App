# rfq-over-limit

Payment customization Function for **goengineer-checkout-disclaimer**.

| Checkout total | Buyer sees |
|---|---|
| Under $15,000 | Card and the other usual methods. "Request a Quote" is hidden. |
| $15,000 or more | **Only** "Request a Quote". Card, Shop Pay, Apple Pay and PayPal are hidden, including the express buttons. |
| B2B buyer (company account) | Unchanged. The rule is skipped. |
| RFQ method not set up | Unchanged. The rule fails open, so checkout never has zero payment methods. |

The limit is checked against the **grand total** (incl. shipping and tax), because that's what the card would be charged.

## 1. Add the extension

From the app folder (`goengineer-checkout-disclaimer`):

```bash
shopify app generate extension --template payment_customization --name rfq-over-limit
# choose JavaScript
```

Replace the two generated files in `extensions/rfq-over-limit/src/` with:

- `cart_payment_methods_transform_run.graphql`
- `cart_payment_methods_transform_run.js`

Then:

```bash
shopify app function typegen --path extensions/rfq-over-limit
```

In the app's root `shopify.app.toml`, add `write_payment_customizations` to `[access_scopes] scopes`. The store will ask you to approve the new scope.

## 2. Create the manual payment method (test store first)

Settings → Payments → Manual payment methods → **Create custom payment method**:

- **Name:** `Request a Quote (orders over $15,000)`. The Function matches any method whose name *contains* the `rfqMethodName` setting, which defaults to `Request a Quote`.
- **Additional details:** e.g. "Orders over $15,000 can't be paid by credit card. Place your order and our team will send you a formal quote and invoice."

## 3. Deploy and turn it on

```bash
shopify app deploy
```

Unlike a validation rule, a payment customization has no toggle in the admin. Turn it on with this mutation, run with the **app's** token (the GraphiQL that `shopify app dev` opens works), against the test store first:

```graphql
mutation {
  paymentCustomizationCreate(paymentCustomization: {
    title: "RFQ only over credit card limit"
    enabled: true
    functionHandle: "rfq-over-limit"
    metafields: [{
      namespace: "$app:rfq"
      key: "config"
      type: "json"
      value: "{\"rfqMethodName\":\"Request a Quote\",\"thresholds\":{\"USD\":15000,\"CAD\":15000},\"defaultThreshold\":15000,\"skipB2B\":true}"
    }]
  }) {
    paymentCustomization { id title enabled }
    userErrors { field message }
  }
}
```

To change the limit later, update the metafield. No redeploy needed.

## 4. Test checklist (test store)

- [ ] Cart at $14,999 → card shows, RFQ hidden
- [ ] Cart at $15,000+ → only RFQ, and no express buttons at the top of checkout
- [ ] Cart under $15,000 whose shipping and tax push it over → switches to RFQ at the payment step
- [ ] CAD market cart → the CAD threshold applies
- [ ] Logged-in B2B company buyer over $15,000 → unchanged
- [ ] Place an RFQ order → order gateway shows "Request a Quote…" and payment status is Pending

## 5. Downstream (Flow 3)

RFQ orders arrive as pending orders with gateway `Request a Quote…`. Flow 3 needs a filter on that gateway (or on a tag added from it) so these orders become **NetSuite Estimates** and not Sales Orders. That's a Celigo/NetSuite change to raise with Matt.
