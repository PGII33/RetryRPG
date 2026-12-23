import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 10_000,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: "http://127.0.0.1:8770",
    trace: "on-first-retry"
  },
  webServer: {
    command: "python3 -m http.server 8770",
    url: "http://127.0.0.1:8770/index.html",
    reuseExistingServer: !process.env.CI,
    stderr: "ignore"
  }
});
