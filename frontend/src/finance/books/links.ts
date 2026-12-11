/** One group of links in the user menu, such as Accounting (J15, here R128). */
export type MenuGroup = { label: string; links: { label: string; to: string }[] };

/** The Accounting pages, in the order the menu lists them (J15). Profit and loss, the Balance
 * sheet and Aged balances join with `reports` (R128). */
export const ACCOUNTING_LINKS: MenuGroup = {
  label: "Accounting",
  links: [{ label: "Journal", to: "/accounting/journal" }],
};

/** An account's ledger, from its key (J15). It has no link in the menu. */
export function ledgerPath(key: string): string {
  return `/accounting/accounts/${key}`;
}
