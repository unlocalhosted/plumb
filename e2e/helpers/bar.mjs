// The one bar as a person reaches it (docs/briefs/one-plumber.md): Alt+B opens it on Fix, and ··· holds the tools the dock
// used to show: History, the keys, and the setup steps left.

const shadow = (page, sel) => page.evaluate((s) => !!document.querySelector('plumb-overlay')?.shadowRoot?.querySelector(s), sel);

/** Fix, open. Left alone when it already is: Alt+B would close it. */
export async function openFix(page) {
  if (!await page.evaluate(() => document.querySelector('plumb-overlay').hasAttribute('data-blueprint'))) await page.keyboard.press('Alt+B');
  await page.locator('plumb-overlay .fx[data-rest] .more').waitFor({ timeout: 20000 });
}

/** One of the tools behind ···: 'history', 'help', or 'setup' (there while setup steps are left). */
export async function openTool(page, name) {
  await openFix(page);
  const row = name === 'setup' ? '.fx-pop .setup' : `.fx-pop .tool[data-tool="${name}"]`;
  // the bar is drawn again as the page is read, so a press that fell between two drawings is made again
  for (let i = 0; i < 5 && !await shadow(page, row); i++) { await page.locator('plumb-overlay .fx .more').click(); await page.waitForTimeout(150); }
  await page.locator(`plumb-overlay ${row}`).click();
}
