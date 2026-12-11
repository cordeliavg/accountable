# Libraries

Part of the [Accountable spec](../spec.md). The libraries the frontend, backend and tests use.

The libraries are popular and well maintained. None of them is hand-rolled.

**Frontend:**

- React Router for pages.
- TanStack Query for data and caching, including the board's optimistic moves.
- TanStack Table for the tables.
- dnd-kit (`@dnd-kit/core` and `@dnd-kit/sortable`) for the pipeline, including keyboard dragging.
- Recharts for the charts.
- React Hook Form with Zod for forms.
- Radix UI primitives for dialogs, switches, popovers, the range picker and the user menu.
- Sonner for toasts.
- `@fontsource` for the fonts.
- `@supabase/supabase-js`, only to sign in, renew and end sessions with Supabase Auth.
- Tailwind CSS (version 4), for the screens that come from the course's code (Products now; quotes, invoices and bills later). They're written with its utility classes, so bringing it keeps them as they are instead of rewriting each one. Its theme points at this app's tokens and its base styles are left out (see [design](design.md)).
- `lucide-react`, the icons those screens use.
- `cmdk`, with Radix's Popover, for the course's searchable pickers: the deal to start a quote on, and Add product on a quote (R87, R88).
- `date-fns`, which the course's quote page and sample invoice use to read and write their dates.

**Backend:**

- FastAPI and Pydantic, with `email-validator` for emails.
- SQLAlchemy Core, with psycopg (version 3) as its Postgres driver.
- Alembic.
- `reportlab`, to draw the quotes' PDFs, and `pillow`, to check that a logo is really a PNG or a JPEG and to read its size (R83, R85). The fonts the PDFs embed are bundled in `backend/accountable/company/fonts`, with their licenses (SIL Open Font License), so nothing loads from the internet.
- PyJWT with `cryptography`, to check Supabase's tokens against the project's public keys, and for the test stand-in to sign its own (R55).
- httpx, for the Copilot: for its tools to call the app's own routes in the same process, as the signed-in person (R58), through httpx's ASGI transport, and to talk to OpenRouter. It was the Copilot's one new dependency, and the reasons are these. It was already in `uv.lock` as a test dependency, since FastAPI's test client uses it, so nothing new is downloaded. The alternatives are worse: calling the server over the network at its own port doesn't work in pytest, where there's no server and no port; calling the route functions directly skips the token check, the validation and the host check that "through the same API" is there to keep; and writing an in-process client by hand is what the stack says not to do. Python's own `urllib` could talk to OpenRouter, but with httpx already there, one client does both.

The Copilot uses no AI library: OpenRouter's API is plain HTTP and JSON, in the shape of OpenAI's chat completions with tools. The frontend reads the answer's stream with the browser's own `fetch`.

**Tests:**

- Vitest and Testing Library.
- pytest with FastAPI's test client, and `pypdf` to read back the text of the quotes' PDFs. The course's recorded pages (`backend/tests/characterization/`) were read back with `pypdf` 6.21.4 and drawn with `reportlab` 5.1.0, so `uv.lock` holds those versions: another version can split the same text into lines differently.
- Playwright Test, using the installed Google Chrome.
