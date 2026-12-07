import { afterEach, describe, expect, it, vi } from "vitest";

const render = vi.fn();
const createRoot = vi.fn<(element: Element) => { render: typeof render; unmount: () => void }>(() => ({
  render,
  unmount: vi.fn(),
}));
vi.mock("react-dom/client", () => ({ createRoot }));
// This checks only that main.tsx starts the app; App and the session have tests of their own,
// and loading them (with supabase-js) would take most of this test's time.
vi.mock("./App", () => ({ App: () => null }));
vi.mock("./auth/SessionProvider", () => ({ SessionProvider: ({ children }: { children: unknown }) => children }));

afterEach(() => document.getElementById("root")?.remove());

describe("main", () => {
  it("starts the app in the page's #root element", async () => {
    const root = document.createElement("div");
    root.id = "root";
    document.body.append(root);
    await import("./main");
    expect(createRoot).toHaveBeenCalledWith(root);
    expect(render).toHaveBeenCalledTimes(1);
  });
});
