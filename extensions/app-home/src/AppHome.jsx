/** @jsxImportSource preact */
import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";

// App Home page: turn the "RFQ over credit card limit" payment rule on/off and edit its limits.
// Payment rules can only be created by the app that owns the function, so this page is how we manage it.

const FUNCTION_HANDLE = "rfq-over-limit";
const NS = "$app:rfq";
const KEY = "config";
const DEFAULT_CONFIG = {
  rfqMethodName: "Request a Quote",
  thresholds: { USD: 15000, CAD: 15000 },
  defaultThreshold: 15000,
  skipB2B: true,
  alsoAllow: ["PURCHASE ORDER"],
};

export default function extension() {
  render(<RfqSettings />, document.body);
}

async function gql(query, variables = {}) {
  const res = await fetch("shopify:admin/api/graphql.json", {
    method: "POST",
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
  return json.data;
}

const LOAD = `{
  paymentCustomizations(first: 25) {
    nodes {
      id title enabled
      metafield(namespace: "${NS}", key: "${KEY}") { jsonValue }
    }
  }
}`;

const CREATE = `mutation($input: PaymentCustomizationInput!) {
  paymentCustomizationCreate(paymentCustomization: $input) {
    paymentCustomization { id title enabled }
    userErrors { field message }
  }
}`;

const UPDATE = `mutation($id: ID!, $input: PaymentCustomizationInput!) {
  paymentCustomizationUpdate(id: $id, paymentCustomization: $input) {
    paymentCustomization { id title enabled }
    userErrors { field message }
  }
}`;

function RfqSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rule, setRule] = useState(null); // existing payment customization, if any
  const [enabled, setEnabled] = useState(true);
  const [usd, setUsd] = useState(String(DEFAULT_CONFIG.thresholds.USD));
  const [cad, setCad] = useState(String(DEFAULT_CONFIG.thresholds.CAD));
  const [methodName, setMethodName] = useState(DEFAULT_CONFIG.rfqMethodName);
  const [skipB2B, setSkipB2B] = useState(DEFAULT_CONFIG.skipB2B);
  const [alsoAllow, setAlsoAllow] = useState(DEFAULT_CONFIG.alsoAllow.join(", "));
  const [message, setMessage] = useState(null); // { tone, text }

  async function load() {
    setLoading(true);
    try {
      const data = await gql(LOAD);
      const found = data.paymentCustomizations.nodes.find((n) => n.metafield) ?? null;
      setRule(found);
      if (found) {
        const c = { ...DEFAULT_CONFIG, ...(found.metafield.jsonValue ?? {}) };
        setEnabled(found.enabled);
        setUsd(String(c.thresholds?.USD ?? c.defaultThreshold));
        setCad(String(c.thresholds?.CAD ?? c.defaultThreshold));
        setMethodName(c.rfqMethodName);
        setSkipB2B(Boolean(c.skipB2B));
        setAlsoAllow((Array.isArray(c.alsoAllow) ? c.alsoAllow : []).join(", "));
      }
    } catch (e) {
      setMessage({ tone: "critical", text: `Couldn't load: ${e.message}` });
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function save() {
    const usdN = Number(usd);
    const cadN = Number(cad);
    if (!(usdN > 0) || !(cadN > 0) || !methodName.trim()) {
      setMessage({ tone: "critical", text: "Limits must be numbers above 0 and the method name can't be blank." });
      return;
    }
    const config = {
      rfqMethodName: methodName.trim(),
      thresholds: { USD: usdN, CAD: cadN },
      defaultThreshold: usdN,
      skipB2B,
      alsoAllow: alsoAllow.split(",").map((s) => s.trim()).filter(Boolean),
    };
    const metafields = [{ namespace: NS, key: KEY, type: "json", value: JSON.stringify(config) }];
    setSaving(true);
    setMessage(null);
    try {
      const data = rule
        ? await gql(UPDATE, { id: rule.id, input: { enabled, metafields } })
        : await gql(CREATE, {
            input: {
              title: "RFQ only over credit card limit",
              enabled,
              functionHandle: FUNCTION_HANDLE,
              metafields,
            },
          });
      const result = rule ? data.paymentCustomizationUpdate : data.paymentCustomizationCreate;
      if (result.userErrors.length) {
        setMessage({ tone: "critical", text: result.userErrors.map((u) => u.message).join("; ") });
      } else {
        setMessage({
          tone: "success",
          text: `Saved. The rule is ${result.paymentCustomization.enabled ? "ON" : "OFF"}.`,
        });
        await load();
      }
    } catch (e) {
      setMessage({ tone: "critical", text: `Save failed: ${e.message}` });
    }
    setSaving(false);
  }

  if (loading) {
    return (
      <s-page heading="RFQ settings">
        <s-section>
          <s-spinner accessibilityLabel="Loading" />
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading="RFQ settings">
      {message ? (
        <s-banner tone={message.tone} dismissible onDismiss={() => setMessage(null)}>
          {message.text}
        </s-banner>
      ) : null}

      <s-section heading="Credit card limit → Request a Quote">
        <s-stack gap="base">
          <s-paragraph>
            When the checkout total is at or above the limit, buyers see only the
            quote method and any methods you keep below (card, Shop Pay, PayPal and
            express buttons are hidden). Under the limit, only the quote method is hidden.
          </s-paragraph>
          <s-paragraph>
            Status: {rule ? (rule.enabled ? "ON" : "OFF") : "Not set up yet"}
          </s-paragraph>

          <s-checkbox
            label="Rule is on"
            checked={enabled}
            onChange={(e) => setEnabled(e.currentTarget.checked)}
          />
          <s-number-field
            label="Limit for USD checkouts"
            value={usd}
            min={1}
            onInput={(e) => setUsd(e.currentTarget.value)}
          />
          <s-number-field
            label="Limit for CAD checkouts"
            value={cad}
            min={1}
            onInput={(e) => setCad(e.currentTarget.value)}
          />
          <s-text-field
            label="Quote payment method name contains"
            details='Must match part of the manual payment method name, e.g. "Request a Quote".'
            value={methodName}
            onInput={(e) => setMethodName(e.currentTarget.value)}
          />
          <s-text-field
            label="Also keep these methods over the limit"
            details='Comma-separated parts of payment method names, e.g. "PURCHASE ORDER". Everything else (card, Shop Pay, PayPal) is hidden over the limit.'
            value={alsoAllow}
            onInput={(e) => setAlsoAllow(e.currentTarget.value)}
          />
          <s-checkbox
            label="Skip B2B (company) buyers"
            checked={skipB2B}
            onChange={(e) => setSkipB2B(e.currentTarget.checked)}
          />
          <s-button variant="primary" loading={saving} onClick={save}>
            {rule ? "Save" : "Create rule"}
          </s-button>
        </s-stack>
      </s-section>
    </s-page>
  );
}
