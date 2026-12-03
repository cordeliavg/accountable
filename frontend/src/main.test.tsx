import { afterEach, describe, expect, it, vi } from "vitest";

const render = vi.fn();
const createRoot = vi.fn<(element: Element) => { render: typeof render; unmount: () => void }>(() => ({
  render,
  unmount: vi.fn(),
}));
vi.mock("react-dom/client", () => ({ createRoot }));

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
