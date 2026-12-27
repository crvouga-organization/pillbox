import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";

test("tracked code, workflows and guides are independent of the former infrastructure", () => {
  // Report paths only, never the contents of a matching line.
  const forbidden = [
    String.raw`crvouga(-organization)?/personal\b|chrisvouga[.]dev\b|ghcr[.]io/crvouga/`,
    String.raw`/llms(-cloud|-local)?[.]txt\b|secret/(data/)?personal/`,
    String.raw`\b(vault|openbao|vault_addr|ghcr_publish_token|deploy_dispatch_token|infra_github_repo|notify_deploy)\b`,
  ];
  const scan = spawnSync(
    "git",
    [
      "grep",
      "-IilE",
      forbidden.join("|"),
      "--",
      ".",
      ":(exclude)tests/independence.test.js",
    ],
    { encoding: "utf8" },
  );
  assert.equal(scan.status, 1, scan.stderr || scan.stdout);
});

const directory = ".github/workflows";
const workflows = Object.fromEntries(
  readdirSync(directory)
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => [file, parse(readFileSync(`${directory}/${file}`, "utf8"))]),
);
const check = workflows["check.yml"];
const release = workflows["publish.yml"];
const publish = release.jobs.publish;

test("only the main-branch publisher can write packages, using its job token", () => {
  assert.deepEqual(check.on, { pull_request: null, workflow_call: null });
  assert.deepEqual(release.on, { push: { branches: ["main"] } });
  assert.deepEqual(release.jobs.validate, {
    uses: "./.github/workflows/check.yml",
  });
  assert.equal(publish.needs, "validate");
  assert.equal(publish.if, undefined);
  assert.deepEqual(publish.permissions, { packages: "write" });
  for (const workflow of [check, release]) {
    assert.doesNotMatch(
      JSON.stringify(workflow),
      /\bsecrets\b|repository_dispatch/i,
    );
    assert.deepEqual(workflow.permissions, { contents: "read" });
  }
  for (const workflow of Object.values(workflows)) {
    for (const job of Object.values(workflow.jobs)) {
      if (job === publish) continue;
      const permissions = job.permissions ?? workflow.permissions;
      assert.notEqual(permissions, "write-all");
      assert.notEqual(permissions?.packages, "write");
    }
  }
  const login = publish.steps.find((step) =>
    step.uses?.startsWith("docker/login-action@"),
  );
  assert.equal(login.with.registry, "ghcr.io");
  assert.equal(login.with.password, "${{ github.token }}");
});

test("the publisher uses the image accepted by the local validation workflow", () => {
  const steps = check.jobs.check.steps;
  const smoke = steps.findIndex(
    (step) => step.run === "./scripts/docker-smoke.sh",
  );
  const save = steps.findIndex((step) => step.run?.startsWith("docker save "));
  const upload = steps.findIndex((step) =>
    step.uses?.startsWith("actions/upload-artifact@"),
  );
  assert.ok(smoke >= 0 && smoke < save && save < upload);
  for (const step of [steps[save], steps[upload]]) {
    assert.equal(
      step.if,
      "github.event_name == 'push' && github.ref == 'refs/heads/main'",
    );
  }
  const download = publish.steps.find((step) =>
    step.uses?.startsWith("actions/download-artifact@"),
  );
  assert.equal(download.with.name, steps[upload].with.name);
  const commands = publish.steps.map((step) => step.run).join("\n");
  assert.doesNotMatch(commands, /docker build/);
  assert.match(commands, /docker load --input pillbox\.tar/);
  assert.ok(
    commands.includes('image="ghcr.io/${GITHUB_REPOSITORY,,}:${GITHUB_SHA}"'),
  );
  assert.match(
    commands,
    /docker tag pillbox:latest "\$image"\s+docker push "\$image"/,
  );
});
