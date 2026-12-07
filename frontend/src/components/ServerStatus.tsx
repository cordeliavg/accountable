import { useQuery } from "@tanstack/react-query";
import { NETWORK_MESSAGE } from "../api/client";

/** Shows a message only when the app can't reach its server. */
export function ServerStatus() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const response = await fetch("/api/health");
      if (!response.ok) throw new Error(`The server answered ${response.status}`);
      return (await response.json()) as { ok: boolean };
    },
    refetchInterval: 30_000,
  });
  if (!health.isError) return null;
  return (
    <div className="server-down" role="alert">
      {NETWORK_MESSAGE}
    </div>
  );
}
