# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong. For every save, check two cases that have slipped through before:
  - **Overlap:** two saves at the same moment, or the same control clicked twice quickly. Neither may fail, be applied out of order, or briefly show an older value.
  - **A failed optimistic save:** it goes back to the saved value and says why, even when it started before that value had loaded.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what `docs/spec.md`, the area files in `docs/specs/` it touches and its own `docs/changes/<branch name>/plan.md` say, with nothing missing and nothing extra. One case has slipped through twice: anything that floats over a panel (a menu, a list of results, a tooltip) must have the `--raised` or `--tooltip` background from `docs/specs/design.md`, never a panel's own, or in dark mode it melts into the black panel under it.
- **Described by the spec:** flag any code the change adds or alters whose behavior the area file for its part of the product doesn't describe, so the spec stays a full description of the product. Also flag the spec files the change should have updated and didn't:
  - an area file that still describes the behavior as it was before the change;
  - a limit of what the change built that the area file's "Known limits" leaves out (missed twice: the brief flash of dark when reseeding, and a person removed in Supabase keeping access until their token expires);
  - `docs/spec.md`'s index out of step with the area files: a requirement missing from it, listed in the wrong file, or defined in two files, or an area file the index doesn't list;
  - `docs/spec.md`'s overview saying something about the product that the change made untrue.
- **Meets STANDARDS.md:** the code the change adds or alters follows `docs/STANDARDS.md`.


## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.