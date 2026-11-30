const { chromium } = require("playwright");
const BASE = "https://policypulse-sage.vercel.app";

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  await page.goto(BASE + "/signin", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(600);
  await page.getByText("Rajeshwari", { exact: false }).first().click();
  await page.waitForURL("**/app**", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);

  const pending = "/app/findings/cmwzd6ix40015n4na0ghxkxg0";
  await page.goto(BASE + pending, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  console.log(
    "BUTTONS:",
    JSON.stringify(
      await page.$$eval("button", (bs) => [
        ...new Set(bs.map((b) => (b.textContent || "").trim()).filter(Boolean)),
      ]),
      null,
      1,
    ),
  );
  console.log(
    "TESTIDS:",
    JSON.stringify(
      await page.$$eval("[data-testid]", (es) => [
        ...new Set(es.map((e) => e.getAttribute("data-testid"))),
      ]),
      null,
      1,
    ),
  );
  const txt = await page.evaluate(() => document.body.innerText);
  console.log(
    "TEXT (from detail):\n",
    txt.split("INTERNAL MAPPING")[1]
      ? "INTERNAL MAPPING" + txt.split("INTERNAL MAPPING")[1].slice(0, 4500)
      : txt.slice(0, 6000),
  );
  await page.screenshot({ path: "video/shots/_pending-top.png" });
  await page.screenshot({ path: "video/shots/_pending-full.png", fullPage: true });

  // open review form if present
  const reviewBtn = page
    .getByRole("button", { name: /review decision|approve draft|approve/i })
    .first();
  if (await reviewBtn.count()) {
    await reviewBtn.scrollIntoViewIfNeeded();
    await reviewBtn.click().catch((e) => console.log("click failed", e.message));
    await page.waitForTimeout(900);
    await page.screenshot({ path: "video/shots/_review-dialog.png" });
    console.log(
      "AFTER CLICK BUTTONS:",
      JSON.stringify(
        await page.$$eval("button", (bs) => [
          ...new Set(bs.map((b) => (b.textContent || "").trim()).filter(Boolean)),
        ]),
        null,
        1,
      ),
    );
    console.log(
      "DIALOG TEXT:\n",
      (await page.evaluate(() => document.body.innerText)).slice(-2500),
    );
    await page.keyboard.press("Escape").catch(() => {});
  } else console.log("no review button");

  // approved finding decision record
  await page.goto(BASE + "/app/findings/cmwzd6ie0000sn4nazfxt4166", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(1800);
  const t2 = await page.evaluate(() => document.body.innerText);
  const i = t2.indexOf("DECISION");
  console.log("APPROVED TAIL:\n", i > -1 ? t2.slice(i, i + 1600) : "no DECISION section");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(600);
  await page.screenshot({ path: "video/shots/_approved-bottom.png" });
  await browser.close();
})();
