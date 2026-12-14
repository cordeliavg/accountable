// ESLint for the frontend: the recommended JavaScript, TypeScript, React Hooks and
// accessibility (jsx-a11y) rules, plus a cyclomatic complexity of at most 15 per function.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import jsxA11y from "eslint-plugin-jsx-a11y";
import globals from "globals";

export default tseslint.config(
  { ignores: ["**/node_modules/", "**/dist/", "**/coverage/"] },
  {
    files: ["frontend/**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      complexity: ["error", 15],
    },
  },
  {
    // A double click's two clicks are a tick apart, so a double-press test written with it passes
    // with the button's ref guard taken out (AGENTS.md, Testing). Seen in bills, products, invoices
    // and the Copilot.
    files: ["frontend/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='dblClick']",
          message: "To test a double press, use pressTwice (test/finance.tsx): two presses inside one act().",
        },
      ],
    },
  },
);
