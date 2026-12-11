import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import { toast } from "sonner";

afterEach(() => {
  cleanup();
  // Sonner gives each new Toaster the messages still showing, which would carry one test's into the next.
  toast.dismiss();
});

// jsdom leaves these out, and Sonner calls them when a message is pressed.
Element.prototype.setPointerCapture ??= () => undefined;
Element.prototype.releasePointerCapture ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;

// jsdom leaves these out too, and cmdk's searchable pickers, from the course's books screens, call them.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;
