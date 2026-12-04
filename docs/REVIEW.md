# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong. For every save, check two cases that have slipped through before:
  - **Overlap:** two saves at the same moment, or the same control clicked twice quickly. Neither may fail, be applied out of order, or briefly show an older value.
  - **A failed optimistic save:** it goes back to the saved value and says why, even when it started before that value had loaded.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches spec.md and plan.md:** the change does what `docs/spec.md` and its own `docs/changes/<branch name>/plan.md` say, with nothing missing and nothing extra.
- **Described by spec.md:** flag any code the change adds or alters whose behavior `docs/spec.md` doesn't describe, so the spec stays a full description of the product.
- **Meets STANDARDS.md:** the code the change adds or alters follows `docs/STANDARDS.md`.


## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.