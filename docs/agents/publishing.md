# Publishing: versioning and the npm release path

Moved verbatim from the former `CLAUDE.md`.

## Versioning

What this repo owes them either way is a **truthful version**. Bump with
`npm version <v> --no-git-tag-version` — **never** a find-and-replace over
`package-lock.json`, which will happily rewrite an unrelated dependency sitting
at the same number (caught doing exactly that to `type-check` while cutting
0.5.0). Then merge, then tag the merge commit `v<version>`.

## Publishing (LIVE, and inert by default)

`@rarebit-one/harness-kernel` is **published on npm** and this repo is
**public**. Publishing runs from `publish.yml` via npmjs **OIDC trusted
publishing** — `id-token: write`, `environment: npm`, provenance attestation,
and **no `NPM_TOKEN` anywhere**.

**Creating a GitHub Release for ANY tag runs this workflow.** The single
mutating step is skipped unless the repo variable `PUBLISH_LIVE` is `"true"`;
everything else — typecheck, lint, test, build, `.d.ts` emit, version
consistency, provenance — runs regardless, and an unarmed run prints what it
*would* have published. So a Release cut by accident is a loud green no-op.

Before arming, record both channels with `npm dist-tag ls @rarebit-one/harness-kernel`.
The switch applies repository-wide. Keep other releases, reruns and manual
dispatches out of the window. Set a short time limit before arming and
use the approved tag and merge commit.

```bash
gh variable set PUBLISH_LIVE --body true --repo rarebit-one/harness-kernel
gh release create vX.Y.Z --title "vX.Y.Z" --notes "..."
```

In Actions, match the **Publish** release run to the tag and commit SHA.
Wait for **Publish package** to succeed and confirm its `ARMED — publishing`
notice names the intended version and dist-tag. A green run with `NOT ARMED`
only performed a dry run.

Disarm immediately after confirmation. Also disarm on any error, cancellation,
unexpected run or timeout, including if release creation fails or no run
appears within that window. Verify the variable is absent from the listing.

```bash
gh variable delete PUBLISH_LIVE --repo rarebit-one/harness-kernel
gh variable list --repo rarebit-one/harness-kernel
```

Disarming cannot stop an already armed run. Cancel unintended runs and
reconcile their results before retrying. Check `npm view @rarebit-one/harness-kernel@X.Y.Z version`
and `npm dist-tag ls @rarebit-one/harness-kernel` against the expected version
and both channel targets. If publication is uncertain, stop and investigate.

**Arming is a separate, reversible act from releasing. Never edit the workflow
to publish** — that makes the armed state invisible and permanent.

### Two things learned bootstrapping this (2026-08-21)

**npm cannot make a FIRST publish via OIDC.** A trusted publisher can only be
configured on a package that already exists (npm/cli#8544 — PyPI allows
pre-registration, npm does not). `0.5.1` was therefore published manually with
`npm publish --no-provenance` and has **no attestation**; `0.5.2` was the first
OIDC release and every version since carries one. If a sibling package ever
needs bootstrapping, this is the sequence, not a bug to debug.

**Going public STRANDS self-hosted CI.** Every org runner group sets
`allows_public_repositories: false` — correct, since a public repo means fork
PRs. This repo had `RUNNER_LABEL` set to a self-hosted label, so the moment it
went public every job queued forever with **nothing red**. The fix was deleting
the repo variable so `runs-on` falls through to the workflows'
`|| 'ubuntu-latest'` fallback, which costs nothing: public repos get unlimited
hosted minutes. **Any repo that goes public next needs the same variable
removed, in the same breath.**

## Prereleases

A consumer that needs a slice before the minor is final gets a prerelease:
`npm version 0.11.0-next.0 --no-git-tag-version`, merge, tag `v0.11.0-next.0`,
follow the same arming, confirmation and disarming steps above with
`--prerelease` on release creation. `publish.yml` publishes a hyphenated
version under the **`next` dist-tag** (`npm publish --tag next`) and anything
else under `latest`, so `npm install @rarebit-one/harness-kernel` keeps
resolving to the last final release and a `^0.10.0` range never picks up a
`0.11.0-next.*`. Consumers opt in by exact version
(`"@rarebit-one/harness-kernel": "0.11.0-next.0"`) or `@next`. Fixes land as
`-next.1`, `-next.2`; the final `0.11.0` is a normal release.

## Rollback and channel recovery

Keep publishing disarmed. Have an authorized npm maintainer compare the
current dist-tags with the recorded targets and verify the known-good
versions exist. Replace the placeholders below and run only the command for
the affected channel. Use a stable version for `latest` and the previous
prerelease for `next`. Stop if the target is unknown or another release
has moved the channel.

```bash
npm dist-tag add @rarebit-one/harness-kernel@GOOD_STABLE latest
npm dist-tag add @rarebit-one/harness-kernel@GOOD_PRERELEASE next
```

Recheck `npm dist-tag ls @rarebit-one/harness-kernel` after each change.
Verify the restored target and that the other channel stayed unchanged.
For a faulty package, deprecate only the exact affected version and verify
the warning. Skip deprecation for a channel mistake alone.

```bash
npm deprecate @rarebit-one/harness-kernel@BAD_VERSION "Regression. Pin GOOD_VERSION until fixed."
npm view @rarebit-one/harness-kernel@BAD_VERSION deprecated
```

Moving a tag and deprecating a version leave existing installs and lockfiles
intact. Semver ranges can still select the faulty version. Consumers should
pin the known-good exact version, refresh their lockfile and rerun tests.
Revert or fix the regression through review and publish a new patch or
prerelease through the steps above. Never reuse a version or rely on unpublish.
