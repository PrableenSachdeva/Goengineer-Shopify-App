/** @jsxImportSource preact */
import "@shopify/ui-extensions/preact";
import { render } from "preact";

export default async () => {
  render(<App />, document.body);
};

function App() {
  return (
    <s-function-settings>
      <s-section heading="Form Studio 1 shipping cap">
        <s-stack gap="base">
          <s-text>
            No settings required. When a Canadian shipping address is entered
            and the cart contains a product tagged
            <s-text type="strong"> form-studio-1-flat-ship</s-text>, each
            shipping option is discounted so the buyer pays no more than
            $140 CAD.
          </s-text>
          <s-text color="subdued">
            US and other destinations are not affected. To change the cap or
            the trigger tag, update the function code and redeploy.
          </s-text>
        </s-stack>
      </s-section>
    </s-function-settings>
  );
}
