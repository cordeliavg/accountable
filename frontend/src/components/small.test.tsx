import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Money } from "./Money";
import { RowActions } from "./RowActions";
import { StageDot, StagePill } from "./StagePill";
import { StatusPill } from "./StatusPill";
import { PageState, RecordHead } from "../pages/RecordShell";
import { Placeholder } from "../pages/Placeholder";

describe("small parts", () => {
  it("Money shows whole dollars, cents on request, or a short amount (R40)", () => {
    const { rerender } = render(<Money cents={123_456} />);
    expect(screen.getByText("$1,235")).toHaveClass("mono");
    rerender(<Money cents={123_456} withCents />);
    expect(screen.getByText("$1,234.56")).toBeInTheDocument();
    rerender(<Money cents={5_800_000} short />);
    expect(screen.getByText("$58K")).toBeInTheDocument();
  });

  it("RowActions names the row in its buttons", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(<RowActions name="Acme" onEdit={onEdit} onDelete={onDelete} />);
    await userEvent.click(screen.getByRole("button", { name: "Edit Acme" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("stage and status pills always say their name, never color alone", () => {
    const { container } = render(
      <>
        <StagePill stage="negotiation" />
        <StatusPill status="qualified" />
        <StageDot stage="won" />
      </>,
    );
    expect(screen.getByText("Negotiation")).toHaveClass("pill");
    expect(screen.getByText("Qualified")).toHaveClass("pill", "status-qualified");
    expect(container.querySelectorAll('.dot[aria-hidden="true"]')).toHaveLength(2);
  });

  it("a record's head links back to its section, with optional meta", () => {
    const { rerender } = render(
      <MemoryRouter>
        <RecordHead section="Deals" sectionPath="/deals" title="Racking" meta={<span>Proposal</span>} actions={null} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Deals" })).toHaveAttribute("href", "/deals");
    expect(screen.getByRole("heading", { level: 1, name: "Racking" })).toBeInTheDocument();
    expect(screen.getByText("Proposal")).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <RecordHead section="Deals" sectionPath="/deals" title="Racking" actions={null} />
      </MemoryRouter>,
    );
    expect(document.querySelector(".meta")).toBeNull();
  });

  it("a record page that is loading or failed says so", () => {
    const { rerender } = render(<PageState isPending error={null} what="deal" />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    rerender(<PageState isPending={false} error={{ status: 404 }} what="deal" />);
    expect(screen.getByText("This deal doesn't exist")).toBeInTheDocument();
    rerender(<PageState isPending={false} error={new Error("boom")} what="deal" />);
    expect(screen.getByText("Couldn't load this deal")).toBeInTheDocument();
    expect(screen.getByText("Check that the server is running, then refresh.")).toBeInTheDocument();
  });

  it("Placeholder shows its title", () => {
    render(<Placeholder title="Page not found" />);
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
  });
});
