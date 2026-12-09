export const browserContractDefaults = {
  timeout: 5000,
  retries: 0,
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  use: {
    // WHY: 公式producerと同じPlaywright同梱Chromiumを使って別プロセスから照合する。
    headless: true,
    viewport: { width: 1280, height: 900 },
  },
} as const;
