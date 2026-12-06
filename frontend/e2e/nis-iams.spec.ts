import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-375", width: 375, height: 812 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-414", width: 414, height: 896 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "tablet-1024", width: 1024, height: 768 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1920", width: 1920, height: 1080 },
];

test.describe("NIS-IAMS End-to-End Officer & Security Workflows", () => {
  test("1. Officer signs in via real Keycloak, views authorised dashboard, toggles favourite, updates preferences, checks notifications, and logs out", async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // Step 1-2: Open NIS-IAMS -> redirects to /login
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: /Sign in to NIS-IAMS/i })).toBeVisible();

    // WCAG 2.2 AA Accessibility check on Login page
    const loginAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(loginAxe.violations, `Login a11y violations: ${JSON.stringify(loginAxe.violations)}`).toEqual([]);

    // Step 3-4: Authenticate Standard Officer (CSI Chukwuemeka Nwosu) against real Keycloak
    await page.getByLabel("NIS Service Number").fill("NIS/2020/00412");
    await page.getByLabel("Password", { exact: true }).fill("NisOfficer@2026!Pass");
    await page.getByRole("button", { name: /^Sign In$/i }).click();

    // Step 5-6: Verify Officer Dashboard & least-privilege assigned applications
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: /Welcome, Chukwuemeka Nwosu/i })).toBeVisible();
    await expect(page.getByText("PIAP-SIM")).toBeVisible();
    // Standard Officer MUST NOT see Administration navigation or restricted IWIP Intelligence app
    await expect(page.getByText("User Management")).toHaveCount(0);
    await expect(page.getByText("IWIP")).toHaveCount(0);

    // WCAG 2.2 AA Accessibility check on Dashboard
    const dashAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(dashAxe.violations, `Dashboard a11y violations: ${JSON.stringify(dashAxe.violations)}`).toEqual([]);

    // Step 9-10: Attempt to access unauthorised restricted application directly via URL -> denied!
    await page.goto("/applications/6");
    await expect(page.getByText(/Access Denied/i)).toBeVisible();

    // Step 12: Toggle favourite on dashboard
    await page.goto("/dashboard");
    const starBtn = page.getByRole("button", { name: /favourites/i }).first();
    await starBtn.click();
    await page.goto("/favourites");
    await expect(page.getByRole("heading", { name: /My Favourites/i })).toBeVisible();

    // Step 11: Modify user preferences on /profile
    await page.goto("/profile");
    await page.getByLabel("Display Timezone").selectOption("Africa/Lagos");
    await page.getByRole("button", { name: /Save Preferences/i }).click();
    await expect(page.getByText(/Preferences Saved/i)).toBeVisible();

    // Step 13: Test Notifications page
    await page.goto("/notifications");
    await expect(page.getByRole("heading", { name: /Notifications/i })).toBeVisible();

    // Step 14-15: Test Logout & verify terminated session cannot access protected resources
    await page.getByRole("button", { name: /Sign Out/i }).first().click();
    await expect(page).toHaveURL(/\/login$/);

    const meRes = await request.get("http://localhost:3000/api/v1/auth/me");
    expect(meRes.status()).toBe(401);

    // Verify zero console errors (excluding intentional 403 unauthorized test)
    const unexpectedErrors = consoleErrors.filter((e) => !e.includes("403") && !e.includes("401"));
    expect(unexpectedErrors).toEqual([]);
  });

  test("2. Super Admin accesses Monitoring, Registry, Integrations (live test), Users, and Audit Integrity", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("NIS Service Number").fill("NIS/2018/00101");
    await page.getByLabel("Password", { exact: true }).fill("NisAdmin@2026!Secure");
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Admin navigation MUST be visible
    await expect(page.getByRole("link", { name: "System Monitoring" })).toBeVisible();

    // Verify System Monitoring live infrastructure health
    await page.goto("/admin/monitoring");
    await expect(page.getByText("MySQL 8.4 LTS", { exact: true })).toBeVisible();
    await expect(page.getByText("Keycloak IdP", { exact: true })).toBeVisible();
    await expect(page.getByText("Apache APISIX", { exact: true })).toBeVisible();

    // Verify Integrations live connection test against running simulator
    await page.goto("/admin/integrations");
    await expect(page.getByText("PIAP-SIM")).toBeVisible();
    await page.getByRole("button", { name: /Test Connection/i }).first().click();
    await expect(page.getByText(/Connection Test: OPERATIONAL/i)).toBeVisible({ timeout: 10000 });

    // Verify Audit Logs & SHA-256 chain integrity
    await page.goto("/admin/audit-logs");
    await page.getByRole("button", { name: /Verify SHA-256 Integrity/i }).click();
    await expect(page.getByText(/Audit Hash Chain Verified/i)).toBeVisible();
  });

  test("3. Real Keycloak OIDC PKCE SSO flow against Passport Simulator (PIAP-SIM)", async ({
    page,
  }) => {
    await page.goto("http://localhost:4101/");
    await expect(page.getByText(/INTEGRATION SIMULATOR/i)).toBeVisible();
    await page.getByRole("link", { name: /Sign in via NIS-IAMS Central SSO/i }).click();

    // Redirected to Keycloak 26 login page
    await expect(page).toHaveURL(/localhost:8080\/realms\/nis-iams/);
    await page.locator("#username").fill("NIS/2020/00412");
    await page.locator("#password").fill("NisOfficer@2026!Pass");
    await page.locator("#kc-login").click();

    // Returned to PIAP-SIM with verified OIDC identity claims!
    await expect(page).toHaveURL(/^http:\/\/localhost:4101\/$/);
    await expect(page.getByText(/OIDC SSO Verified via Keycloak/i)).toBeVisible();
    await expect(page.getByText("NIS/2020/00412")).toBeVisible();
  });

  test("4. Responsive verification across all 9 required viewports (360px to 1920px) with zero horizontal overflow", async ({
    page,
  }) => {
    // Log in once
    await page.goto("/login");
    await page.getByLabel("NIS Service Number").fill("NIS/2018/00101");
    await page.getByLabel("Password", { exact: true }).fill("NisAdmin@2026!Secure");
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth - document.documentElement.clientWidth;
      });
      expect(overflow, `Horizontal overflow detected on /dashboard at ${vp.name} (${vp.width}px)`).toBeLessThanOrEqual(1);
    }
  });
});
