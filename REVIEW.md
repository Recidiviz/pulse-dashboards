# Review instructions

Each team keeps the checks for its code in a `REVIEW.md` in that code's folder, such as `apps/@meetings/REVIEW.md`, and Code Review reads it on top of this file. This file holds only what a folder's file cannot set: severity, exclusions, and caps, each scoped to a team's paths.

## Meetings

These rules apply only to changes under `apps/@meetings/`, `libs/@meetings/`, and `.github/workflows/meetings-*`.

### What to report

Report only Important findings, and at most three per PR. If more than three qualify, keep the three most severe. If none qualify, say so in one line and stop.

A finding is Important when the author has to act on it before merging: the change would break behavior, show one state's or one staff member's data to someone else, leak PII, make a deploy hard to roll back, or rebuild something that already exists. Do not report Nits. Style, naming, refactoring ideas, and anything that comes down to preference stay out of the review.

Back every claim about behavior with a `file:line` citation from the source, not an inference from a name.

### Trivial PRs

Do not review a PR that changes only docs, comments, user-facing copy, snapshots, or lockfiles. Say it needs no review in one line, without reading past the diff.

### Do not report

- Anything CI already enforces: ESLint (including the ban on user-facing code importing admin code), steiger, Prettier, type errors, and drift between `schema.prisma` and its migrations
- SQL under `libs/@meetings/prisma/prisma/migrations/`; review the `schema.prisma` change instead
- `*.enc.yaml` files, which are encrypted, and image and font assets

## Dependency bumps

These rules apply only to PRs opened by `dependabot[bot]` or `aikido-autofix[bot]`, and to PRs from `claude[bot]` with the `Type: Dependency Upgrade` label. `dependency-bump-automerge.yml` asks for a review of such a PR only when it cannot merge it on its own, and its comment says why. A lockfile-only bump still gets a review here.

### What to check

- For each bumped package, read the release notes between the old and new versions and list the breaking or behavior changes.
- Find where this repo uses the changed APIs, with `file:line` citations, and say whether a test or a CI job covers that use.
- If a check failed, say whether the bump causes the failure. Name the line in the log or source.
- Flag a new transitive package, an install script, or a source other than the public npm or PyPI registry.

### What to report

End with one line that says either that the bump is safe to approve, or what has to change first. Do not report style or version-pinning preferences.
