import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { it } from "vitest"

it("publishes only the successfully attested tarball", () => {
  const workflow = readFileSync(".github/workflows/publish.yml", "utf8")
  const steps = workflow.split(/^      - name: /m)
  const index = steps.findIndex((step) => step.startsWith("Pack tarball\n"))
  assert.ok(index > 0)
  const pack = steps[index]!
  const attest = steps[index + 1]!
  const publish = steps[index + 2]!
  assert.match(attest, /uses: actions\/attest-build-provenance@/)
  assert.match(attest, /^ +subject-path: \$\{\{ env\.TARBALL \}\}$/m)
  // Both steps must retain the default success condition.
  assert.doesNotMatch(attest, /^ +(?:continue-on-error|if):/m)
  assert.match(publish, /^Publish package\n        run: \|/)
  assert.equal(workflow.match(/npm pack\b/g)?.length, 1)

  const cwd = mkdtempSync(join(tmpdir(), "publish-workflow-"))
  const env = { HOME: cwd, PATH: cwd, GITHUB_ENV: join(cwd, "env") }
  try {
    writeFileSync(join(cwd, "stale.tgz"), "old")
    const stubs = `
node() { echo "$VERSION"; }
npm() {
  case "$1" in
    pack) echo packed > fixture.tgz; echo fixture.tgz ;;
    publish) [[ "$(<"$2")" == packed ]] || exit 1; echo "$@" >> calls ;;
    *) exit 1 ;;
  esac
}
`
    const script = (step: string) => stubs + step.split("run: |\n")[1]!.replace(/^ {10}/gm, "")
    execFileSync("/bin/bash", ["-ec", script(pack)], { cwd, env, stdio: "ignore" })
    assert.equal(readFileSync(env.GITHUB_ENV, "utf8").trim(), "TARBALL=fixture.tgz")

    for (const [dry, live, version] of [
      ["true", "true", "1.0.0"],
      ["false", "false", "1.0.0"],
      ["false", "true", "1.0.0"],
      ["false", "true", "1.0.0-beta.1"],
    ] as const) {
      const command = script(publish)
        .replace(/\$\{\{ github\.event_name .*?\}\}/, dry)
        .replace("${{ vars.PUBLISH_LIVE }}", live)
      execFileSync("/bin/bash", ["-ec", command], {
        cwd,
        stdio: "ignore",
        env: { ...env, TARBALL: "fixture.tgz", VERSION: version },
      })
    }
    assert.deepEqual(readFileSync(join(cwd, "calls"), "utf8").trim().split("\n"), [
      "publish fixture.tgz --dry-run",
      "publish fixture.tgz --dry-run",
      "publish fixture.tgz --tag latest",
      "publish fixture.tgz --tag next",
    ])
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})
