const test = require("node:test");
const assert = require("node:assert/strict");
const { infraFailure, rerunBlocked } = require("./dependency_bump_rerun.js");

// Lines copied from real failed jobs, with the timestamp prefix GitHub adds.
const SPOT =
  "2026-11-23T22:57:53.0157836Z ##[error]AWS interrupted the EC2 Spot instance running this job. RunsOn can retry it after the workflow run finishes.";
const APT =
  "2026-11-30T13:29:00.4000000Z W: Failed to fetch https://archive.ubuntu.com/ubuntu/dists/noble/InRelease  Could not wait for server fd - select (11: Resource temporarily unavailable)";
const REGISTRY = [
  "2026-11-23T23:04:31.1234567Z ➤ YN0035: │ dompurify@npm:3.5.0: The remote server failed to provide the requested resource",
  "2026-11-23T23:04:31.1234568Z ➤ YN0035: │   Response Code: 403 (Forbidden)",
  "2026-11-23T23:04:31.1234569Z ➤ YN0035: │   Request Method: GET",
  "2026-11-23T23:04:31.1234570Z ➤ YN0035: │   Request URL: https://registry.stepsecurity.io/javascript/dompurify/-/dompurify-3.5.0.tgz",
].join("\n");
const SNAPSHOT = [
  "2026-11-25T15:30:00.0000000Z     Error: expect(string).toMatchSnapshot(expected)",
  "2026-11-25T15:30:00.0000001Z   2 failed",
].join("\n");

test("infraFailure recognizes infrastructure failures only", () => {
  assert.equal(infraFailure(SPOT).reason, "spot instance interrupted");
  assert.equal(infraFailure(APT).reason, "Ubuntu package mirror unreachable");
  assert.equal(
    infraFailure(REGISTRY).reason,
    "package registry refused a new version",
  );
  assert.equal(infraFailure(SNAPSHOT), null);
  assert.equal(infraFailure(""), null);
});

test("rerunBlocked limits attempts and waits for the registry cooldown", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  const done = (attempt, updated) => ({
    status: "completed",
    run_attempt: attempt,
    updated_at: updated,
  });
  const spot = infraFailure(SPOT);
  const registry = infraFailure(REGISTRY);

  assert.equal(rerunBlocked(done(1, "2026-12-02T11:55:00Z"), spot, now), null);
  assert.equal(
    rerunBlocked(done(3, "2026-12-02T11:55:00Z"), spot, now),
    "already ran 3 times",
  );
  assert.equal(
    rerunBlocked(
      {
        status: "in_progress",
        run_attempt: 1,
        updated_at: "2026-12-02T11:55:00Z",
      },
      spot,
      now,
    ),
    "the run has not finished",
  );
  assert.match(
    rerunBlocked(done(1, "2026-12-02T06:00:00Z"), registry, now),
    /waiting 12 hours/,
  );
  assert.equal(
    rerunBlocked(done(1, "2026-12-01T20:00:00Z"), registry, now),
    null,
  );
  assert.equal(
    rerunBlocked(done(1, "2026-12-02T11:55:00Z"), null, now),
    "not an infrastructure failure",
  );
});
