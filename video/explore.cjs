const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    colorScheme: "light",
  });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") console.log("CONSOLE ERR:", m.text().slice(0, 200));
  });

  await page.goto("https://policypulse-sage.vercel.app/signin", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "video/shots/_signin.png" });

  await page.getByText("Rajeshwari", { exact: false }).first().click();
  await page.waitForURL("**/app**", { timeout: 30000 }).catch(() => console.log("no /app url"));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "video/shots/_dashboard.png" });

  const links = await page.$$eval("a[href]", (as) => [
    ...new Set(as.map((a) => a.getAttribute("href"))),
  ]);
  console.log("LINKS:", JSON.stringify(links, null, 1));

  const buttons = await page.$$eval("button", (bs) =>
    [...new Set(bs.map((b) => (b.textContent || "").trim().slice(0, 60)))].filter(Boolean),
  );
  console.log("BUTTONS:", JSON.stringify(buttons, null, 1));

  const h = await page.evaluate(() => document.body.innerText.slice(0, 3000));
  console.log("TEXT:", h);
  await browser.close();
})();
