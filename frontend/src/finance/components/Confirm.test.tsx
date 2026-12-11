import { render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { user } from "../../test/finance";
import { Confirm } from "./Confirm";

/** A button that opens the dialog, as Mark as sent, Accept and Decline do on a quote's page. */
function Opener() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Accept
      </button>
      {open && (
        <Confirm
          tone="primary"
          title="Accept QT-0004?"
          message="This can't be undone."
          confirmLabel="Accept quote"
          onConfirm={async () => setOpen(false)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

describe("Confirm", () => {
  it.each([
    ["Escape", async () => user().keyboard("{Escape}")],
    ["Cancel", async () => user().click(screen.getByRole("button", { name: "Cancel" }))],
    ["its own button", async () => user().click(screen.getByRole("button", { name: "Accept quote" }))],
  ])("gives focus back to the button that opened it when closed by %s (design.md, Dialogs)", async (_how, close) => {
    render(<Opener />);
    const opener = screen.getByRole("button", { name: "Accept" });
    await user().click(opener);
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
    await close();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
  });
});
