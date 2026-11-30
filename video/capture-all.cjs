const { chromium } = require("playwright");
const BASE = "https://policypulse-sage.vercel.app";
const SHOT = "video/shots/";

async function signIn(ctx, name) {
  const page = await ctx.newPage();
  await page.goto(BASE + "/signin", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(700);
  await page.getByText(name, { exact: false }).first().click();
  await page.waitForURL("**/app**", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1800);
  return page;
}

(async () => {
  const browser = await chromium.launch();

  // Landing + sign-in (anonymous)
  {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: SHOT + "landing.png" });
    await page.screenshot({ path: SHOT + "landing-full.png", fullPage: true });
    const aria = await page.$$eval("button", (bs) =>
      bs.map((b) => b.getAttribute("aria-label") || b.textContent.trim()).filter(Boolean),
    );
    console.log("LANDING BUTTONS:", JSON.stringify(aria));
    await page.goto(BASE + "/signin", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: SHOT + "signin.png" });
    await ctx.close();
  }

  // Owner: dashboard, findings, audit, assistant, data, email, dark
  {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await signIn(ctx, "Rajeshwari");
    await page.screenshot({ path: SHOT + "dashboard.png" });
    const aria = await page.$$eval("button", (bs) =>
      bs.map((b) => b.getAttribute("aria-label") || b.textContent.trim()).filter(Boolean),
    );
    console.log("APP BUTTONS:", JSON.stringify(aria));

    await page.goto(BASE + "/app/findings?severity=CRITICAL", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: SHOT + "findings-critical.png" });

    await page.goto(BASE + "/app/audit", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: SHOT + "audit.png" });

    await page.goto(BASE + "/app/circulars", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: SHOT + "circulars.png" });

    await page.goto(BASE + "/app/data", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: SHOT + "discovery.png" });

    await page.goto(BASE + "/app/settings/email", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: SHOT + "email-settings.png" });
    console.log("EMAIL TEXT:", (await page.evaluate(() => document.body.innerText)).slice(0, 1200));

    await page.goto(BASE + "/app/assistant", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const input = page.locator('textarea, input[type="text"]').first();
    if (await input.count()) {
      await input.fill("Can we store payment data in Singapore?");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(12000);
      await page.screenshot({ path: SHOT + "assistant.png" });
      await page.waitForTimeout(15000);
      await page.screenshot({ path: SHOT + "assistant-late.png" });
      console.log(
        "ASSISTANT TEXT:",
        (await page.evaluate(() => document.body.innerText)).slice(0, 2000),
      );
    }

    // dark mode
    await page.goto(BASE + "/app", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1200);
    const themeBtn = page
      .locator("header button")
      .filter({ hasNotText: /Rajeshwari/ })
      .last();
    const btnCount = await themeBtn.count();
    console.log("theme candidates", btnCount);
    const toggled = await page.evaluate(() => {
      const btns = [...document.querySelectorAll("button")];
      const b = btns.find(
        (x) =>
          /theme|dark|light/i.test(x.getAttribute("aria-label") || "") || x.querySelector("svg"),
      );
      if (b) {
        b.click();
        return b.getAttribute("aria-label") || "clicked";
      }
      return "none";
    });
    console.log("toggle:", toggled);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: SHOT + "dashboard-dark.png" });
    await ctx.close();
  }

  // Viewer: read-only finding + forbidden audit
  {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await signIn(ctx, "Nikhil Rao");
    await page.goto(BASE + "/app/findings", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const href = await page.$$eval(
      'a[href*="/app/findings/"]',
      (as) => as[0] && as[0].getAttribute("href"),
    );
    if (href) {
      await page.goto(BASE + href, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1800);
      await page.screenshot({ path: SHOT + "viewer-finding.png" });
      console.log(
        "VIEWER BUTTONS:",
        JSON.stringify(
          await page.$$eval("button", (bs) => [
            ...new Set(bs.map((b) => (b.textContent || "").trim()).filter(Boolean)),
          ]),
        ),
      );
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(500);
      await page.screenshot({ path: SHOT + "viewer-finding-bottom.png" });
    }
    await page.goto(BASE + "/app/audit", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: SHOT + "viewer-audit.png" });
    console.log(
      "VIEWER AUDIT TEXT:",
      (await page.evaluate(() => document.body.innerText)).slice(0, 500),
    );
    await ctx.close();
  }

  // Isolation tenant
  {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await signIn(ctx, "Tara Singh");
    await page.screenshot({ path: SHOT + "isolation.png" });
    console.log("TARA TEXT:", (await page.evaluate(() => document.body.innerText)).slice(0, 1200));
    await page.goto(BASE + "/app/findings", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: SHOT + "isolation-findings.png" });
    await ctx.close();
  }

  // Mobile
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await signIn(ctx, "Rajeshwari");
    await page.screenshot({ path: SHOT + "mobile-dashboard.png" });
    await page.goto(BASE + "/app/findings/" + "cmwzd6ix40015n4na0ghxkxg0", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: SHOT + "mobile-finding.png" });
    await ctx.close();
  }

  await browser.close();
})();
