import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { APP_ROUTE } from "../src/app/routeMetadata.js"

test("Vercel rewrites only known client routes, leaving missing assets and APIs as 404s", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"))
  const routes = Object.values(APP_ROUTE).filter(path => path !== "/")
  assert.deepEqual(config.rewrites.map(rule => rule.source).sort(), routes.sort())
  for (const rule of config.rewrites) assert.equal(rule.destination, "/index.html")
})
