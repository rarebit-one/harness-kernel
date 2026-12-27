import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "vitest"

test("release guide requires run confirmation before disarming and documents recovery", () => {
  const guide = readFileSync(new URL("../docs/agents/publishing.md", import.meta.url), "utf8")
  const arm = guide.indexOf("gh variable set PUBLISH_LIVE")
  const release = guide.indexOf("gh release create")
  const disarm = guide.indexOf("gh variable delete PUBLISH_LIVE")
  assert(arm >= 0 && arm < release && release < disarm)

  const confirmation = guide.slice(release, disarm)
  assert.match(confirmation, /Publish package.*succeed/)
  assert.match(confirmation, /\bARMED — publishing/)
  assert.match(confirmation, /dist-tag/)

  const recovery = guide.slice(disarm)
  assert.match(recovery, /gh variable list/)
  assert.match(recovery, /npm dist-tag ls/)
  assert.match(recovery, /npm dist-tag add \S+@\S+ latest/)
  assert.match(recovery, /npm dist-tag add \S+@\S+ next/)
  assert.match(recovery, /npm deprecate \S+@\S+ /)
  assert.match(recovery, /npm view \S+ deprecated/)
  assert.match(recovery, /pin .*exact version/i)
})
