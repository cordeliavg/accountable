import { ToggleGroup } from "radix-ui";
import type { RangeKey } from "../../api/types";

export const RANGES: { key: RangeKey; label: string; phrase: string }[] = [
  { key: "3m", label: "3 months", phrase: "last 3 months" },
  { key: "6m", label: "6 months", phrase: "last 6 months" },
  { key: "12m", label: "12 months", phrase: "last 12 months" },
  { key: "ytd", label: "This year", phrase: "this year" },
];

export const rangePhrase = (range: RangeKey) => RANGES.find((r) => r.key === range)?.phrase ?? "";

/** The dashboard range, as a segmented control (R36). */
export function RangePicker({ value, onChange }: { value: RangeKey; onChange: (range: RangeKey) => void }) {
  return (
    <ToggleGroup.Root
      type="single"
      className="range"
      aria-label="Range"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as RangeKey);
      }}
    >
      {RANGES.map((r) => (
        <ToggleGroup.Item key={r.key} value={r.key}>
          {r.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
