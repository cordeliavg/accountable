# Platform

Part of the [Accountable spec](../spec.md). How the app starts, keeps its data and puts the sample data back, and how fast it must be.

## Requirements

### General

- **R1** `npm run dev` starts the API and the web app together on Mac, Linux and Windows. The web app runs at http://localhost:5173 and the API on port 8000. `ACCOUNTABLE_WEB_PORT` and `ACCOUNTABLE_API_PORT` change the ports. The first time, `npm install` is needed; `uv run` installs the Python packages by itself on first use. Those steps need the internet, and the app never does after that.
  - Both servers listen on 127.0.0.1 only. The app opens only at `localhost` or `127.0.0.1`; any other name for the computer gets "Accountable only answers on this computer. Open it at http://localhost:5173." with the web app's own port.
- **R2** On first start, with no database file, the backend creates the database and loads the sample data. An existing database is left as it is.
- **R3** Every change is saved to the database as soon as it's made. There is no Save step beyond each form's own button. Every change is still there after a refresh and after a restart. Two saves made at the same moment both succeed: the second waits for the first.
- **R4** `npm run seed` asks the user to type `yes`, then replaces all data with the sample data. It works while the app is running, and never deletes the database file.
- **R5** Each test run uses a database of its own and never touches the user's data.
- **R6** Out of scope: everything listed under "Not in the product yet" in [the overview](../spec.md#overview).

### Speed

- **R42** With 5,000 contacts, 5,000 deals and 20,000 activities:
  - each table opens, searches and sorts in under 1 second;
  - the dashboard loads in under 1 second;
  - a drag on the board saves without visible lag.

## Known limits

- Windows is supported by design but hasn't been tested on a Windows machine.
