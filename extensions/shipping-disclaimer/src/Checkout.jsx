import "@shopify/ui-extensions/preact";
import { render } from "preact";
import {
  useAttributeValues,
  useBuyerJourneyIntercept,
  useExtensionCapability,
} from "@shopify/ui-extensions/checkout/preact";

// Note attribute written to the order so the acknowledgment is on record
const ATTRIBUTE_KEY = "shipping_charge_acknowledged";

const DEFAULTS = {
  // Leave blank to apply to every shipping option that costs $0.00
  target_option_title: "",
  banner_heading: "Shipping is billed separately",
  disclaimer_text:
    "Although shipping shows as $0.00 here, actual freight charges will be calculated and billed separately after your order is placed.",
  checkbox_label:
    "I understand and agree that shipping will be charged separately.",
};

export default function extension() {
  render(<ShippingDisclaimer />, document.body);
}

function ShippingDisclaimer() {
  // This target renders once per shipping option; shopify.target is the option we're attached to.
  const option = shopify.target.value;
  const isSelected = shopify.isTargetSelected.value;
  // Editor sends blank fields as "", so only override a default when there's real text.
  const settings = withDefaults(shopify.settings.value, DEFAULTS);

  // Match by exact title if one is configured; otherwise match any $0.00 option.
  const configuredTitle = normalize(settings.target_option_title);
  const isTargetOption = configuredTitle
    ? normalize(option?.title) === configuredTitle
    : Number(option?.cost?.amount ?? NaN) === 0;

  const [ackValue] = useAttributeValues([ATTRIBUTE_KEY]);
  const acknowledged = ackValue === "true";

  const canBlock = useExtensionCapability("block_progress");
  const editorType = shopify.extension.editor?.type;

  useBuyerJourneyIntercept(({ canBlockProgress }) => {
    if (canBlockProgress && isTargetOption && isSelected && !acknowledged) {
      return {
        behavior: "block",
        reason: "Shipping acknowledgment required",
        errors: [
          {
            message:
              "Please confirm you understand that shipping will be billed separately before continuing.",
          },
        ],
      };
    }
    return { behavior: "allow" };
  });

  async function onToggle(event) {
    const checked = event.target.checked;
    await shopify.applyAttributeChange({
      type: "updateAttribute",
      key: ATTRIBUTE_KEY,
      value: checked ? "true" : "false",
    });
  }

  // Only show under the specific shipping option, and only once the buyer has picked it.
  if (!isTargetOption || !isSelected) return null;

  return (
    <s-stack gap="small-200">
      {editorType === "checkout" && !canBlock ? (
        <s-banner tone="warning" heading="Block progress is not enabled">
          Turn on "Block progress" for this app block in the checkout editor,
          otherwise buyers can continue without checking the box.
        </s-banner>
      ) : null}

      <s-banner tone="warning" heading={settings.banner_heading}>
        {settings.disclaimer_text}
      </s-banner>

      <s-checkbox
        checked={acknowledged}
        onChange={onToggle}
        label={settings.checkbox_label}
        required
      />
    </s-stack>
  );
}

function normalize(value) {
  return (value ?? "").trim().toLowerCase();
}

function withDefaults(values, defaults) {
  const result = { ...defaults };
  for (const [key, value] of Object.entries(values ?? {})) {
    if (typeof value === "string" ? value.trim() !== "" : value != null) {
      result[key] = value;
    }
  }
  // The title is the one field where blank is meaningful (means "any $0 option").
  result.target_option_title = values?.target_option_title ?? "";
  return result;
}
