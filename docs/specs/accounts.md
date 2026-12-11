# People and sign-in

Part of the [Accountable spec](../spec.md). Signing in and out, the people who use Accountable, who added and last changed each record, the user menu and each person's own settings.

## Requirements

### Signing in

- **R46** Accountable is for the people added to its Supabase project, and nobody else.
  - Signed out, every page shows the sign-in screen, whatever its address. After signing in, the person lands on the page they asked for, or on the dashboard.
  - Sign-in takes an email and a password, checked by Supabase Auth. The browser holds only the project's address and its publishable key, never a secret key.
  - A wrong email or password shows "That email and password don't match." above the fields, keeps the email and clears the password. If Supabase can't be reached, it says "Couldn't reach the sign-in service. Check your internet connection and try again." While it waits, the button says "Signing in…" and can't be pressed again.
  - There's no sign-up page and no password reset. People are added, with their passwords, in Supabase's dashboard. Sign-ups are turned off in the project's Auth settings, so nobody can add themselves through Supabase's own API with the publishable key.
  - A person stays signed in through a refresh and a restart of the browser or the app, until they sign out. Their session is renewed without them noticing. If it can't be renewed, the sign-in screen opens with "Your session has ended. Sign in again." and, once they sign in, takes them back to the same page.
  - Signing out (R50) ends the session in Supabase and in the browser, drops every record the page was holding and the Copilot's conversation, and shows the sign-in screen.
- **R47** The backend checks the person on every request.
  - Every `/api` route except `/api/health` needs `Authorization: Bearer <token>`, with an access token that Supabase Auth issued for this project: signed with one of the project's public keys, from `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, not expired, issued by `<SUPABASE_URL>/auth/v1` and with the `authenticated` role. The backend keeps the public keys for up to 10 minutes, so most requests don't wait on Supabase.
  - Any other request gets a 401 with the code `not_signed_in` and no data. The frontend then tries once to renew the session, and shows the sign-in screen if Supabase refuses. If Supabase can't be reached to renew it, the session hasn't ended: the person stays signed in, the request fails with "Can't reach the Accountable server. Check your internet connection and try again.", and the next request tries again.
  - The person is the token's subject (`sub`). Who added or changed a record, and whose settings are read and saved, always come from the token, never from the request's body, address or other headers. A field in a request body that names a person is ignored.
  - `/api/health` answers `{"ok": true}` and nothing else, signed in or not, so Render can check the service.

### People

- **R48** The backend keeps a row for each person the first time their token reaches it, and updates it when their token shows a new email or display name. That way other people's names can be shown on records.
  - A person is shown by the `display_name` in their Supabase user metadata, or by their email when there's none.
  - Their initials are the first letters of the first and last words of the display name, in capitals: "Ana Ruiz" gives "AR", "Ana María de la Cruz" gives "AC", "Ana" gives "A". Accents are kept: "Álvaro Peña" gives "ÁP". Without a display name, the initial is the first letter of the email.
  - A change to a person's display name or email shows everywhere once they next use the app.
  - A person removed in Supabase can't sign in any more, and the records they added keep their name. A session they already had open lasts until its token expires (see Known limits).

### Who added and who last changed

- **R49** Every organization, contact, deal and activity keeps who added it and who last changed it, and when.
  - The person who added it is the one whose save created it, through a form, the board's "Add deal", or a rule: a stage-change or status-change entry is added by the person whose save caused it.
  - The person who last changed it is the one behind the latest change: an edit, a move on the board (stage or place), a follow-up marked done, or a change a rule made because of their save, such as a contact becoming a customer when their deal is won, or a deal losing its organization when the organization is deleted with "Delete only this record".
  - A change the Copilot makes, once the person confirms its card, is theirs, like a change made through a form (R61).
  - Records and activities from the sample data have no person, and show "Sample data" in place of a name.
  - A record's page says "Added by Ana Ruiz · Last changed by Luis Ortega". "Last changed by" is left out until someone changes the record after it was added. A record from the sample data says "From the sample data", followed by "· Last changed by …" once someone has changed it.
  - Timeline entries and the dashboard's recent activity show who added each entry, after its time: "Dec 2, 2026, 3:30 PM · Ana Ruiz". An activity's last change is kept but not shown.

### The user menu

- **R50** The right end of the top bar has a round button showing the person's initials. Its label, which is also its tooltip, is "Account: Ana Ruiz", or the email when there's no display name. It opens the user menu, which holds:
  - the person's name and email, or the email alone when there's no display name;
  - "Theme", with three choices, Light, Dark and System, and the current one ticked (R45);
  - "Accounting", a group with Profit and loss, Balance sheet, Journal and Aged balances (R128);
  - "Company settings", which opens the company's settings page (R76);
  - "Sign out".

  Choosing a theme applies it at once and closes the menu. The menu works from the keyboard: Enter, Space or the down arrow opens it, the arrow keys move through it, Enter or Space chooses, and Escape closes it, with focus going back to the button.

### Each person's settings

- **R51** The theme (R45) and the dashboard range (R36) belong to each person.
  - They are saved in the database under the person, so they follow them to any browser or computer, and one person's choice never changes another person's screen.
  - A person who hasn't chosen yet has System and Last 6 months.
  - The browser keeps a copy of the theme of the last person who signed in on it, read before the first paint, so pages and the sign-in screen open with no flash. Signing out keeps the copy. The next person to sign in on that browser gets their own saved theme as soon as it loads.
  - `npm run seed` leaves people and their settings as they are (R4).

## Screens

- **Sign-in screen.** The page color fills the screen, with no top bar. In the middle sits a panel 400px wide, in the panel color, rounded 12px, with no outline and the dialog shadow. It holds:
  - the Accountable wordmark;
  - the heading "Sign in";
  - the Email and Password fields, each with its label above it, with the cursor in Email when the screen opens;
  - any error, in the form error box above the fields;
  - a full-width primary "Sign in" button, Sea Green with Midnight text;
  - under the button, in muted text: "New to Accountable? Ask whoever set it up for your team to add you."

  Enter in either field signs in. The screen follows the browser's copy of the theme, or the device's setting when there's no copy.
- **Initials button.** A 32px circle filled with `--ink`, with the initials in `--on-ink`: Midnight with white text in light mode, Sea Mist with page-colored text in dark mode. Instrument Sans, 13px, semibold.
- **User menu.** It opens under the initials button, lined up with its right edge: a panel 240px wide, in the `--raised` color, rounded 12px, with no outline and the dialog shadow. The item under the pointer or reached with the keyboard has the `--raised-hover` fill.
  - At the top, the name in ink and the email under it in muted text.
  - Then the muted label "Theme" and its three choices, each with an icon (a sun, a moon, a screen). The chosen one has a check in Sea Green Text.
  - Then "Sign out", with its icon.
  - The groups are set apart by space, not by lines.
- **Who added it.** On a record page, the "Added by … · Last changed by …" line sits at the foot of the details panel, in muted text. On timelines and in recent activity, the name follows the time in the same muted line.

## Known limits

- Nothing updates live. Changes other people make show when a page next loads its data, such as on opening it or on a refresh.
- When two people edit the same record, the later save wins, with no warning.
- A form left open when the session can't be renewed loses what was typed in it.
- People are added, renamed and removed only in Supabase's dashboard. Accountable has no page that lists them.
- A person removed in Supabase keeps any session already open until its access token expires (an hour, unless the project sets another length), since the backend checks tokens with the project's public keys and doesn't ask Supabase about each one. They can't sign in again or renew it.
