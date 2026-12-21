# Issue tracker: GitHub issues

Issues and PRDs live in GitHub issues on
[`leomontigatti/ringmaster`](https://github.com/leomontigatti/ringmaster/issues), reached with
`gh`. `#N` is an issue or a pull request of that repo.

## Conventions

- **Bodies and comments go through `--body-file`**, so the text never reaches the shell, and a
  comment opens with the agent note of the `pr` skill.
- **Infer nothing from the title alone.** Reading the description and its comments is the first
  step of any issue work.

The operations:

- **Create**: `gh issue create --title "..." --body-file <file> --label "..."`, with
  `--parent <PRD>` for a native sub-issue.
- **Read**: `gh issue view <n>`, then `gh issue view <n> --comments`. For a closed issue also
  read `stateReason`: `gh issue view <n> --json number,title,state,stateReason,closedAt,comments`.
- **Find**: `gh issue list --search "<words>" --state all`.
- **Comment**: `gh issue comment <n> --body-file <file>`.
- **Labels**: `gh issue edit <n> --add-label "..."` and `--remove-label "..."`.
- **Start**: `gh issue edit <n> --add-assignee @me`; an issue already assigned to someone else
  is theirs.
- **Open the PR**: its body's closing line is `Closes #N`, one line per issue
  ([pull-requests.md](./pull-requests.md)).
- **Close**: see [Closing an issue](#closing-an-issue).

## Labels

The label set, triage and the queue are shared: `~/.agents/workflow/labels/README.md`.
**Triaged means ready.** A triaged issue (one `priority:*`, at least one type) without
`question` is ready for an agent; a decision Leo owes adds `question`; hands-on work is assigned
to Leo, not labelled. This project has no extra labels, so it has no `.github/labels.json`.
`pnpm check:labels` fails CI when a workflow, a script or a doc in this directory names a label
outside the set in a `--label` flag or a `priority:` or `source:` name
([scripts.md](../operations/scripts.md)), so write label commands in full.

`priority:urgent` is usually empty: it is for data that is lost or wrong, data that leaks
across organizations or reaches someone it should not, and anything that stops a business from
running its day.

A race is weighed as the `implement` skill's step 2 says, with the actors from
[review.md](review.md#hotspots). The usual recommendations here, which a measured frequency
or the fix's cost overrides:

- silent: a write lost, or data reaching another organization: `priority:next`, and
  `priority:urgent` once a business is live;
- loud (a refusal or an error the user retries) with nothing lost: `priority:later` at most;
- a window that needs one person in two places at once, or opens a few times a year:
  `priority:parked` with what would widen it, or closed as not planned when the fix costs more
  than the hits.

## Closing an issue

Closing means a decision was made. It does not mean code changed.

| Outcome             | How to close                                                     | Closing comment                                    |
| ------------------- | ---------------------------------------------------------------- | -------------------------------------------------- |
| **Built**           | a merged PR whose body says `Closes #N`, or `--reason completed` | none needed: the linked, merged PR is the evidence |
| **Deferred**        | `gh issue close <n> --reason "not planned"`                      | **required**: `Closure: deferred to #<number>`     |
| **Decided against** | `gh issue close <n> --reason "not planned"`                      | **required**: `Closure: decided against — <why>`   |
| **Out of scope**    | `gh issue close <n> --reason "not planned"`                      | **required**: `Closure: out of scope — <why>`      |
| **Duplicate**       | `gh issue close <n> --duplicate-of <number>`                     | none needed                                        |

"Built" means the change is on `main`. A deferral names its follow-up issue, which must exist
before the close, and re-points anything blocked on this issue at the follow-up.

Do not infer from a completed close that anything was built. Check the code or the closing
discussion before repeating the claim anywhere durable.

## Ticket operations

The `to-spec` and `to-tickets` skills use this section.

- **The PRD** is an issue labelled with a priority and its type, with the description from
  the `to-spec` template.
- **Tickets** are native sub-issues of the PRD, one level deep, created in the order they will be
  implemented with `gh issue create ... --parent <PRD>`, each with the PRD's priority and type
  ([Labels](#labels)). Check first that the PRD has none yet
  (`gh issue view <PRD> --json subIssues --jq '.subIssues.totalCount'` is `0`), and publish no
  slice before the user approves the slicing. Its open ones are
  `gh issue view <PRD> --json subIssues --jq '.subIssues.nodes[] | select(.state == "OPEN") | .number'`.
- **Blocking** is GitHub's native relation: `gh issue edit <ticket> --add-blocked-by <other>`,
  and GitHub counts a closed blocker as cleared. The queue skips an issue whose
  `gh issue view <n> --json blockedBy --jq '[.blockedBy.nodes[] | select(.state == "OPEN") | .number]'`
  lists an open blocker; `blockedBy` and `subIssues` are objects, `{nodes, totalCount}`, so a
  query reads `.nodes[]`. A "Blocked by #N" line in the description is for the reader; it does
  not block anything.
- **Two slices that each add a migration** get a blocking edge between them. Run in
  parallel, they would take the same migration number.
- **Test seams**: each ticket has a `## Test seams` section after its acceptance
  criteria, taken from the PRD's Testing Decisions ([PRD workflow](#prd-workflow)).
- **Do not close or edit the PRD** from a ticket session; the PRD PR's thread closes it after
  the merge.

## PRD workflow

- The PRD is filed per [Ticket operations](#ticket-operations).
- **Testing Decisions names the test seams**: the public interfaces the behaviour is
  tested through (a server function, a route's loader or action, a pure module). The
  `tdd` skill tests only at seams agreed up front, and this is the point where a
  human agrees them.
- Triage: one `priority:*` and at least one type label ([Labels](#labels)). Ask the
  priority together with the seams when the conversation has not settled it. No other triage state is needed.
