const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  await page.goto("https://policypulse-sage.vercel.app/signin", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  await page.getByText("Rajeshwari", { exact: false }).first().click();
  await page.waitForURL("**/app**", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);

  await page.goto("https://policypulse-sage.vercel.app/app/findings", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "video/shots/_findings.png" });
  const rows = await page.$$eval('a[href*="/app/findings/"]', (as) =>
    as.map((a) => ({
      href: a.getAttribute("href"),
      text: (a.textContent || "").trim().slice(0, 120),
    })),
  );
  console.log("FINDING LINKS:", JSON.stringify(rows.slice(0, 20), null, 1));

  if (rows[0]) {
    await page.goto("https://policypulse-sage.vercel.app" + rows[0].href, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: "video/shots/_finding-detail.png" });
    await page.screenshot({ path: "video/shots/_finding-full.png", fullPage: true });
    console.log(
      "DETAIL TEXT:\n",
      (await page.evaluate(() => document.body.innerText)).slice(0, 6000),
    );
    const buttons = await page.$$eval("button", (bs) => [
      ...new Set(bs.map((b) => (b.textContent || "").trim()).filter(Boolean)),
    ]);
    console.log("BUTTONS:", JSON.stringify(buttons, null, 1));
    const sel = await page.$$eval("[data-testid]", (es) => [
      ...new Set(es.map((e) => e.getAttribute("data-testid"))),
    ]);
    console.log("TESTIDS:", JSON.stringify(sel, null, 1));
  }

  await page.goto("https://policypulse-sage.vercel.app/app/audit", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "video/shots/_audit.png" });
  console.log("AUDIT TEXT:\n", (await page.evaluate(() => document.body.innerText)).slice(0, 2500));
  await browser.close();
})();
