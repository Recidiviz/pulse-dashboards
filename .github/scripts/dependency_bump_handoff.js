// Hands a bot dependency-bump PR to people when dependency-bump-automerge.yml
// cannot merge it on its own. A handoff requests review from the team that
// owns the changed files and from Aurora, and asks Claude Code Review to
// review the bump. Each PR is handed off once; MARKER in the comment records
// that. Claude PR Steward is not asked, because it skips PRs that a bot
// opened, even when a person comments "@claude steward" or adds its label.
//
// Run the tests with: node --test .github/scripts/

// The first entry whose prefix matches a changed file names that file's team,
// and files that match no entry belong to DEFAULT_TEAM. Dependabot updates the
// root npm workspace and apps/@reentry/backend (see .github/dependabot.yml).
const OWNERS = [{ prefix: "apps/@reentry/", team: "cpa-eng" }];
const DEFAULT_TEAM = "polaris-core";

// Aurora runs the dependency-bump automation, so it is asked on every handoff.
const ALWAYS_TEAM = "aurora";

const MARKER = "<!-- dependency-bump-handoff -->";

// Only PRs with this label are dependency bumps (the same label the gate
// requires). claude[bot] also opens ordinary code PRs, which are not handed
// off.
const BUMP_LABEL = "Type: Dependency Upgrade";

// Gate refusal codes that a later push from the bot clears, so they are not
// a reason to hand off. A PR that stays refused for one of these is handed
// off by the merge job once it is STALE_HOURS old.
const TRANSIENT_CODES = new Set(["state", "draft", "head_changed", "actor"]);

// How long after its last push an unapproved bot PR waits before the merge
// job hands it off. The approve job decides within minutes of a push.
const STALE_HOURS = 24;

const SOURCE_NAMES = {
  "dependabot[bot]": "Dependabot",
  "aikido-autofix[bot]": "Aikido AutoFix",
  "claude[bot]": "Claude",
};

// Returns the teams to request for a PR that changes these file paths, the
// owning teams first and ALWAYS_TEAM last.
function reviewTeams(paths) {
  const teams = new Set();
  for (const path of paths) {
    const owner = OWNERS.find((o) => path.startsWith(o.prefix));
    teams.add(owner ? owner.team : DEFAULT_TEAM);
  }
  teams.add(ALWAYS_TEAM);
  return [...teams];
}

// Returns true when a gate refusal reason, such as
// "[update_type] glob is a semver-major update", needs a person.
function needsPerson(reason) {
  const code = /^\[([\w-]+)\]/.exec(reason ?? "")?.[1];
  return Boolean(code) && !TRANSIENT_CODES.has(code);
}

// Returns the body of the handoff comment, which starts with the Code Review
// command and carries MARKER. author is the PR author's login; reason says
// why the workflow could not merge the PR. Code Review takes its checks for
// bumps from the "Dependency bumps" section of REVIEW.md, not from this text.
function handoffComment(author, reason) {
  const source = SOURCE_NAMES[author] ?? author;
  return `@claude review

${MARKER}
This is a ${source} dependency bump that \`dependency-bump-automerge.yml\` could not merge on its own: ${reason}. The teams requested above own it, and a person from one of them needs to approve it.`;
}

// Requests reviewers and posts the handoff comment, unless an earlier
// handoff's MARKER is already on the PR. github is an authenticated Octokit
// for a user with write access; Code Review ignores comments from
// github-actions[bot].
async function handOff({ github, core, owner, repo, pr, reason }) {
  if (!pr.labels?.some((l) => l.name === BUMP_LABEL)) return false;
  try {
    const comments = await github.paginate(github.rest.issues.listComments, {
      owner,
      repo,
      issue_number: pr.number,
      per_page: 100,
    });
    if (comments.some((c) => c.body?.includes(MARKER))) return false;

    const files = await github.paginate(github.rest.pulls.listFiles, {
      owner,
      repo,
      pull_number: pr.number,
      per_page: 100,
    });
    const teams = reviewTeams(files.map((f) => f.filename));
    // The comment carries MARKER, which stops later handoffs, so it is posted
    // only after the teams are requested. A failed request is retried by the
    // next scheduled run.
    await github.rest.pulls.requestReviewers({
      owner,
      repo,
      pull_number: pr.number,
      team_reviewers: teams,
    });
    await github.rest.issues.createComment({
      owner,
      repo,
      issue_number: pr.number,
      body: handoffComment(pr.user.login, reason),
    });
    core.notice(
      `#${pr.number}: handed off to ${teams.join(", ")} and Claude (${reason}).`,
    );
    return true;
  } catch (e) {
    // A handoff error must not stop the run from merging other PRs.
    core.warning(`#${pr.number}: could not hand off: ${e.message}`);
    return false;
  }
}

module.exports = {
  ALWAYS_TEAM,
  BUMP_LABEL,
  DEFAULT_TEAM,
  MARKER,
  STALE_HOURS,
  handOff,
  handoffComment,
  needsPerson,
  reviewTeams,
};
