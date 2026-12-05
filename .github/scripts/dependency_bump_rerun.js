// Decides whether dependency-bump-automerge.yml should rerun a failed job on
// an approved bump PR. Only failures caused by the CI infrastructure qualify,
// never test failures, and each workflow run is rerun a limited number of
// times, so a real failure stays failed and the PR waits for a person.
//
// Run the tests with: node --test .github/scripts/

// Each pattern matches a log line that only the infrastructure produces.
// waitHours is how long after the failure a rerun can first help: a spot
// interruption or a mirror outage can pass in minutes, but the StepSecurity
// registry refuses a package version until it is 7 days old.
const INFRA_FAILURES = [
  {
    reason: "spot instance interrupted",
    pattern: /AWS interrupted the EC2 Spot instance/,
    waitHours: 0,
  },
  {
    reason: "Ubuntu package mirror unreachable",
    pattern:
      /Failed to fetch https?:\/\/(archive|security)\.ubuntu\.com\/\S* +Could not/,
    waitHours: 0,
  },
  {
    reason: "runner lost",
    pattern:
      /The runner has received a shutdown signal|lost communication with the server/,
    waitHours: 0,
  },
  {
    reason: "package registry refused a new version",
    pattern:
      /Response Code: 403 \(Forbidden\)\s*\n.*\n.*Request URL: https:\/\/registry\.stepsecurity\.io\//,
    waitHours: 12,
  },
];

// A workflow run is rerun at most this many times (run_attempt starts at 1).
const MAX_ATTEMPTS = 3;

// Returns the matching entry of INFRA_FAILURES for a job log, or null.
function infraFailure(log) {
  return INFRA_FAILURES.find((f) => f.pattern.test(log)) ?? null;
}

// Returns null when the run may be rerun now, or the reason it may not.
// run is { status, run_attempt, updated_at }; now is a Date.
function rerunBlocked(run, failure, now) {
  if (!failure) return "not an infrastructure failure";
  if (run.status !== "completed") return "the run has not finished";
  if (run.run_attempt >= MAX_ATTEMPTS) {
    return `already ran ${run.run_attempt} times`;
  }
  const hours = (now - new Date(run.updated_at)) / 3600000;
  if (hours < failure.waitHours) {
    return `${failure.reason}; waiting ${failure.waitHours} hours before a rerun`;
  }
  return null;
}

module.exports = { INFRA_FAILURES, MAX_ATTEMPTS, infraFailure, rerunBlocked };
