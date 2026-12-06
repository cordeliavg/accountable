# Activities and follow-ups

Part of the [Accountable spec](../spec.md). Notes, calls and emails, and the follow-ups they carry.

## Requirements

### Activities and follow-ups

- **R20** An activity is a note, a call or an email. It has:
  - a description;
  - when it happened (now by default);
  - an optional follow-up date;
  - a "Done" flag for the follow-up;
  - who added it and who last changed it (R49).

  Activities can be edited and deleted. Stage-change and status-change entries can't.
- **R21** When an activity is logged on a deal with a main contact, an "Also show on the contact's timeline" box appears, ticked by default. Ticked, the activity also shows on that contact's timeline (see the rules in [the data model](data-model.md)).
- **R22** A follow-up that isn't done is "Overdue" if its date is before today, and "Upcoming" otherwise. It shows on the dashboard until it's marked done.
