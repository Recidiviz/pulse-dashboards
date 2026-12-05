const test = require("node:test");
const assert = require("node:assert/strict");
const {
  BUMP_LABEL,
  MARKER,
  handOff,
  handoffComment,
  needsPerson,
  reviewTeams,
} = require("./dependency_bump_handoff.js");

test("reviewTeams maps paths to owners and always adds Aurora", () => {
  assert.deepEqual(
    reviewTeams([
      "apps/@reentry/backend/uv.lock",
      "apps/@reentry/backend/pyproject.toml",
    ]),
    ["cpa-eng", "aurora"],
  );
  assert.deepEqual(reviewTeams(["package.json", "yarn.lock"]), [
    "polaris-core",
    "aurora",
  ]);
  assert.deepEqual(
    reviewTeams(["yarn.lock", "apps/@reentry/frontend/package.json"]),
    ["polaris-core", "cpa-eng", "aurora"],
  );
  assert.deepEqual(reviewTeams([]), ["aurora"]);
});

test("needsPerson hands off lasting refusals only", () => {
  assert.equal(
    needsPerson("[update_type] glob is a semver-major update"),
    true,
  );
  assert.equal(
    needsPerson(
      "[commit] commit abc is authored by someone, not dependabot[bot]",
    ),
    true,
  );
  assert.equal(
    needsPerson(
      "[file_type] src/a.ts is not a dependency manifest or lockfile",
    ),
    true,
  );
  assert.equal(
    needsPerson(
      "[actor] the synchronize event came from someone, not dependabot[bot]",
    ),
    false,
  );
  assert.equal(
    needsPerson(
      "[head_changed] the PR head is not the commit this event is for",
    ),
    false,
  );
  assert.equal(needsPerson("[draft] the PR is a draft"), false);
  assert.equal(needsPerson("no code"), false);
  assert.equal(needsPerson(undefined), false);
});

test("handoffComment starts with the Code Review command", () => {
  const body = handoffComment("dependabot[bot]", "test_staff failed");
  assert.match(body, /^@claude review\n/);
  assert.ok(body.includes(MARKER));
  assert.match(body, /Dependabot dependency bump/);
  assert.match(body, /test_staff failed/);
  assert.match(handoffComment("aikido-autofix[bot]", "x"), /Aikido AutoFix/);
});

// A fake Octokit that records the calls handOff makes.
function fakeGithub(existingComments) {
  const calls = [];
  const rest = {
    issues: {
      listComments: "listComments",
      createComment: async (args) =>
        calls.push(["comment", args.body.split("\n")[0]]),
    },
    pulls: {
      listFiles: "listFiles",
      requestReviewers: async (args) =>
        calls.push(["reviewers", args.team_reviewers]),
    },
  };
  const paginate = async (fn) =>
    fn === "listComments"
      ? existingComments
      : [{ filename: "apps/@reentry/backend/uv.lock" }];
  return { github: { rest, paginate }, calls };
}
const core = { notice() {}, warning() {} };
const pr = {
  number: 1,
  user: { login: "dependabot[bot]" },
  labels: [{ name: BUMP_LABEL }],
};

test("handOff requests owners and comments once", async () => {
  const fresh = fakeGithub([{ body: "unrelated" }]);
  assert.equal(
    await handOff({ ...fresh, core, owner: "o", repo: "r", pr, reason: "x" }),
    true,
  );
  assert.deepEqual(fresh.calls, [
    ["reviewers", ["cpa-eng", "aurora"]],
    ["comment", "@claude review"],
  ]);

  const done = fakeGithub([{ body: `@claude review\n\n${MARKER}\n...` }]);
  assert.equal(
    await handOff({ ...done, core, owner: "o", repo: "r", pr, reason: "x" }),
    false,
  );
  assert.deepEqual(done.calls, []);
});

test("handOff skips PRs without the dependency label", async () => {
  const fresh = fakeGithub([]);
  const plain = { number: 2, user: { login: "claude[bot]" }, labels: [] };
  assert.equal(
    await handOff({
      ...fresh,
      core,
      owner: "o",
      repo: "r",
      pr: plain,
      reason: "x",
    }),
    false,
  );
  assert.deepEqual(fresh.calls, []);
});

test("handOff leaves no marker when the review request fails", async () => {
  const fresh = fakeGithub([]);
  fresh.github.rest.pulls.requestReviewers = async () => {
    throw new Error("Validation Failed");
  };
  const warnings = [];
  const result = await handOff({
    ...fresh,
    core: { notice() {}, warning: (m) => warnings.push(m) },
    owner: "o",
    repo: "r",
    pr,
    reason: "x",
  });
  assert.equal(result, false);
  assert.deepEqual(fresh.calls, []);
  assert.equal(warnings.length, 1);
});
