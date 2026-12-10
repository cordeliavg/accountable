# Platform

Part of the [Accountable spec](../spec.md). How the app starts, where it runs, where its settings and data are kept, how the sample data is put back, whose "today" it uses, and how fast it must be.

## Requirements

### General

- **R1** `npm run dev` starts the API and the web app together on Mac, Linux and Windows, working on the Supabase project named in `.env` (R53). The web app runs at http://localhost:5173 and the API on port 8000. `ACCOUNTABLE_WEB_PORT` and `ACCOUNTABLE_API_PORT` change the ports. The first time, `npm install` is needed; `uv run` installs the Python packages by itself on first use. The app needs an internet connection, to reach Supabase, and OpenRouter when the Copilot is used (R64).
  - Both servers listen on 127.0.0.1 only. The app opens only at `localhost` or `127.0.0.1`; any other name for the computer gets "Accountable only answers on this computer. Open it at http://localhost:5173." with the web app's own port.
  - `npm run dev` and Render use the same Supabase project, so what's done on this computer is done to the team's data.
- **R2** When the backend starts, it runs any migrations not yet run. When the migrations create the tables from nothing, it then loads the sample data. A database that already has its tables is otherwise left as it is.
  - Migrations take a lock first, so two servers starting at once, such as `npm run dev` and Render, run them one after the other.
  - Each migration works with the code from before it as well as the code after it, since a branch run with `npm run dev` migrates the database that Render's older code is still using.
  - So a database already at a migration the code doesn't have, from a newer branch, is left as it is: the server logs a warning and starts, and so does `npm run seed`.
- **R3** Every change is saved to the database as soon as it's made. There is no Save step beyond each form's own button. Every change is still there after a refresh and after a restart. Two saves made at the same moment, by one person or two, both succeed: the second waits for the first.
- **R4** `npm run seed` replaces every organization, contact, deal and activity with the sample data, for everyone using that database. People and their settings are kept.
  - Before it changes anything, it names the database it will replace and asks for a confirmation. On Supabase, the user types the project's ref, the first part of `SUPABASE_URL`'s address (`abcdefghij` in `https://abcdefghij.supabase.co`). On a SQLite file, they type `yes`. Anything else changes nothing.
  - The `--yes` flag, which skips the question for the tests, works only on SQLite.
  - It works while the app is running, and never deletes a SQLite database file.
- **R5** Each test run uses SQLite databases of its own and the stand-in for Supabase Auth (R55). It sets its own settings over any in `.env`, never reaches Supabase, OpenRouter or the internet, and never touches the team's data. The Copilot's model is the stand-in for OpenRouter (R66), whatever key `.env` holds. `npm run check` passes the same with or without the settings in `.env`, and CI needs no secrets.
- **R6** Out of scope: everything listed under "Not in the product yet" in [the overview](../spec.md#overview).

### Settings

- **R53** The app's settings come from the environment, or for `npm run dev`, `npm start` and `npm run seed`, from `.env` in the project folder:
  - `DATABASE_URL`: the database. For Supabase, its session pooler connection string, `postgresql://postgres.<ref>:<password>@aws-<region>.pooler.supabase.com:5432/postgres`. Supabase's direct connection needs IPv6 on its free plan, and the session pooler doesn't. A `sqlite:///…` address names a SQLite file, as the tests and `npm run dev:offline` use.
  - `SUPABASE_URL`: the project's address, `https://<ref>.supabase.co`.
  - `SUPABASE_PUBLISHABLE_KEY`: the project's publishable key (`sb_publishable_…`).

  Two more settings are for the Copilot (R64), and are optional:
  - `OPENROUTER_API_KEY`: the OpenRouter key, which starts `sk-or-v1-`. Without it, the app runs as usual and the Copilot panel says it isn't set up.
  - `OPENROUTER_MODEL`: the model, `openrouter/free` when it isn't set.

  `npm run dev` and `npm start` pass both to the backend, which reads them when it starts, so a change to them needs a restart. In test mode, which the tests and `npm run dev:offline` use, the backend ignores them and uses the stand-in for OpenRouter (R66).

  Only `SUPABASE_URL` and the publishable key reach the browser; the OpenRouter key never does. `.env.example` lists the five settings with placeholders, the two OpenRouter ones marked optional, and `.env` stays out of git. Without all three of the first, `npm run dev`, `npm run build`, `npm start` and `npm run seed` stop before doing anything and name what's missing, such as "Accountable needs DATABASE_URL in .env. See .env.example."

### Running on Render

- **R54** Accountable runs on Render's free plan as one web service, described in `render.yaml` at the project's root.
  - The build installs the Python and Node packages and builds the frontend.
  - The service starts with one command, which runs the migrations (R2) and then serves both the API under `/api` and the built frontend from the one FastAPI server, on Render's `PORT`. Any other path that isn't a built file gets the frontend's `index.html`, so a page's address works when it's opened directly.
  - It answers at its `onrender.com` address, over HTTPS. The page check in R1 and the API's `Host` check ([API](api.md)) also accept that address, which Render gives the service as `RENDER_EXTERNAL_HOSTNAME`.
  - The three settings (R53) are entered in Render's dashboard. `render.yaml` names them, and `OPENROUTER_API_KEY`, with `sync: false` and holds no values. Its health check is `/api/health`.
  - Render asks for `sync: false` settings only when a service is first set up, so on an existing service `OPENROUTER_API_KEY` is added by hand, under the service's Environment, before the merge that brings the Copilot. `OPENROUTER_MODEL` is optional and added the same way.
  - `npm run build` and then `npm start` run the app on this computer the way Render runs it: one server at http://localhost:8000 (or `PORT`), signed in against the Supabase project in `.env`. It listens on 127.0.0.1, and on 0.0.0.0 only on Render, where `RENDER` is set.
  - `npm start` doesn't build the frontend. It first checks `frontend/dist`: with no build it stops with "The frontend isn't built. Run npm run build first.", and with a build older than the frontend's code it warns "The built frontend is older than its code. Run npm run build to see your latest changes." and starts anyway.

### Working without Supabase

- **R55** `npm run dev:offline` runs the app on this computer with no Supabase and no internet, for ui-check and for trying things out. It has:
  - its own SQLite database, with fresh sample data each time it starts;
  - a stand-in for Supabase Auth with three made-up people, Ana Ruiz, Luis Ortega and one with no display name. It prints their emails and passwords when it starts. The passwords were made up for this and belong to nobody;
  - the web app at http://localhost:5190 and the API on port 8190, so it can run alongside `npm run dev` and the end-to-end tests;
  - the stand-in for OpenRouter (R66), so the Copilot panel works with scripted answers and no key.

  The stand-in answers the same requests as Supabase Auth, at the backend's own address, and signs its tokens with a key it makes when it starts. The app signs in and checks tokens exactly as it does with Supabase. The end-to-end tests use the same stand-in. It exists only in test mode (`ACCOUNTABLE_TEST=1`), and the backend refuses to start in test mode with a `DATABASE_URL` that isn't SQLite, so the stand-in can never sign anyone in to the team's data.

### Time

- **R56** "Today", and the days and months the dashboard counts in, belong to the signed-in person: they're worked out in the time zone their browser sends with each request. A request with no time zone, or one the backend doesn't know, uses UTC. Work that no person's request asks for, `npm run seed` and the sample data loaded on first start, counts from the computer's own today, which on Render is UTC.

### Speed

- **R42** With 5,000 contacts, 5,000 deals and 20,000 activities:
  - each table opens, searches and sorts in under 1 second;
  - the top-bar search answers in under 1 second;
  - the dashboard loads in under 1 second;
  - a drag on the board saves without visible lag.

## Known limits

- `npm run dev` gives the Copilot the real model and the team's data: a change confirmed on a card there is a change to the shared data.
- Windows is supported by design but hasn't been tested on a Windows machine.
- On Render's free plan, the service spins down after 15 minutes without a visit, and the first visit after that takes about a minute.
- The speed figures in R42 are measured by the tests, on SQLite. On Supabase, each request also waits on the network between the server and the database, and nothing measures that.
- `npm run dev` works on the team's data, so a mistake made while developing is a mistake in the shared data.
