/** One group of links in the user menu, such as Accounting (J15, here R128). */
export type MenuGroup = { label: string; links: { label: string; to: string }[] };

/** The Accounting pages, in the order the menu lists them (J15, here R128). */
export const ACCOUNTING_LINKS: MenuGroup = {
  label: "Accounting",
  links: [
    { label: "Profit and loss", to: "/accounting/profit-and-loss" },
    { label: "Balance sheet", to: "/accounting/balance-sheet" },
    { label: "Journal", to: "/accounting/journal" },
    { label: "Aged balances", to: "/accounting/aged-balances" },
  ],
};

/** An account's ledger, from its key (J15). It has no link in the menu. */
export function ledgerPath(key: string): string {
  return `/accounting/accounts/${key}`;
}
