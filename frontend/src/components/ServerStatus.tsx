import { useQuery } from "@tanstack/react-query";

/** Shows a message only when the app can't reach its server. */
export function ServerStatus() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const response = await fetch("/api/health");
      if (!response.ok) throw new Error(`The server answered ${response.status}`);
      return (await response.json()) as { status: string };
    },
    refetchInterval: 30_000,
  });
  if (!health.isError) return null;
  return (
    <div className="server-down" role="alert">
      Can't reach the Accountable server. Check that <code>npm run dev</code> is still running.
    </div>
  );
}
