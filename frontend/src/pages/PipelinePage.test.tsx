import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PipelinePage } from "./PipelinePage";
import { deal, pipelineOf } from "./pipeline/fixtures";
import { mockApi, renderWithProviders } from "../test/utils";

afterEach(() => vi.unstubAllGlobals());

const board = pipelineOf([
  deal(1, "new", 100_000, { name: "Fleet tracking pilot" }),
  deal(2, "proposal", 5_800_000, { name: "Warehouse racking upgrade" }),
  deal(3, "won", 20_000, { name: "Route planning licence" }),
]);

describe("Pipeline page (R10, R28, R43)", () => {
  it("shows the open totals and the board", async () => {
    mockApi(({ url }) => (url.pathname === "/api/pipeline" ? { body: board } : undefined));
    renderWithProviders(<PipelinePage />, { path: "/pipeline", route: "/pipeline" });
    expect(screen.getByText("Loading the board…")).toBeInTheDocument();
    expect(screen.getByTestId("open-count")).toHaveTextContent("–");
    expect(await screen.findByText("Fleet tracking pilot")).toBeInTheDocument();
    expect(screen.getByTestId("open-count")).toHaveTextContent("2");
    expect(screen.getByTestId("open-value")).toHaveTextContent("$59,000");
    expect(screen.getByTestId("open-expected")).toHaveTextContent("$29,100");
  });

  it("searches the board as the user types", async () => {
    mockApi(({ url }) => (url.pathname === "/api/pipeline" ? { body: board } : undefined));
    renderWithProviders(<PipelinePage />, { path: "/pipeline", route: "/pipeline" });
    await screen.findByText("Fleet tracking pilot");
    await userEvent.type(screen.getByRole("searchbox", { name: "Search deals on the board" }), "warehouse");
    await waitFor(() => expect(screen.queryByText("Fleet tracking pilot")).not.toBeInTheDocument());
    expect(screen.getByText("Warehouse racking upgrade")).toBeInTheDocument();
  });

  it("opens a deal when its card is clicked", async () => {
    mockApi(({ url }) => (url.pathname === "/api/pipeline" ? { body: board } : undefined));
    renderWithProviders(<PipelinePage />, { path: "/pipeline", route: "/pipeline" });
    await userEvent.click(await screen.findByText("Fleet tracking pilot"));
    expect(await screen.findByTestId("elsewhere")).toBeInTheDocument();
  });

  it("adds a deal in New from the header, or in a column's own stage", async () => {
    mockApi(({ url }) => (url.pathname === "/api/pipeline" ? { body: board } : undefined));
    renderWithProviders(<PipelinePage />, { path: "/pipeline", route: "/pipeline" });
    await screen.findByText("Fleet tracking pilot");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    let dialog = await screen.findByRole("dialog", { name: "Add deal" });
    expect(within(dialog).getByLabelText("Stage")).toHaveValue("new");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const proposal = screen.getByRole("region", { name: "Proposal" });
    await userEvent.click(within(proposal).getByRole("button", { name: "+ Add deal" }));
    dialog = await screen.findByRole("dialog", { name: "Add deal" });
    expect(within(dialog).getByLabelText("Stage")).toHaveValue("proposal");
  });

  it("says when the board can't be loaded", async () => {
    mockApi(({ url }) => (url.pathname === "/api/pipeline" ? { status: 500, body: {} } : undefined));
    renderWithProviders(<PipelinePage />, { path: "/pipeline", route: "/pipeline" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the board");
  });
});
