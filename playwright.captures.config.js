import { defineConfig } from "@playwright/test"

import baseConfig from "./playwright.config.js"

// Screenshot capture scripts for UI polish rounds. These write images and are
// not part of the test gate. Run: npx playwright test -c playwright.captures.config.js zz-app
export default defineConfig({
  ...baseConfig,
  testDir: "./tests/captures",
  outputDir: "./test-results/captures",
})
