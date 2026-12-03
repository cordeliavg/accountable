import type { ReactNode } from "react";

export function Badge({ tone, children }: { tone: "late" | "soon" | "done" | "muted"; children: ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function LateBadge() {
  return <Badge tone="late">Late</Badge>;
}
