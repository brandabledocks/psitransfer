'use strict';
/* global HTMLImageElement, document, innerWidth, getComputedStyle */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');

/** @param {string} url @param {ReturnType<import('../scripts/brand').readBrand>} brand */
module.exports = async function browserTransfer(url, brand) {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    for (const locale of ['en-US', 'da-DK']) {
      await exercise(locale);
    }
  } finally {
    await browser.close();
  }

  /** @param {string} locale */
  async function exercise(locale) {
    const page = await browser.newPage({viewport: {width: 375, height: 760}, locale});
    page.setDefaultTimeout(15000);
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    const file = Buffer.from([0, 65, 255, 66, 0]);
    const name = 'browser-transfer.bin';
    const danish = locale === 'da-DK';
    const language = danish ? 'da' : 'en';
    const picker = page.getByRole('button', {name: danish ? 'Slip dine filer her' : 'Drop your files here'});
    await picker.waitFor();
    await page.locator('#fileInput:enabled').waitFor({state: 'attached'});
    // Register the chooser listener before tabbing so Chromium is ready to intercept it.
    const chooser = page.waitForEvent('filechooser');
    for (let i = 0; i < 8 && !await picker.evaluate(node => node === document.activeElement); i++) {
      await page.keyboard.press('Tab');
    }
    assert(await picker.evaluate(node => node === document.activeElement &&
      getComputedStyle(node).outlineStyle === 'solid'));
    await page.keyboard.press(danish ? 'Space' : 'Enter');
    await (await chooser).setFiles({name, mimeType: 'application/octet-stream', buffer: file});
    const rgb = [1, 3, 5].map(i => parseInt(brand.primaryColor.slice(i, i + 2), 16));
    const color = `rgb(${rgb.join(', ')})`;
    async function checkBrand() {
      assert.equal(await page.locator('html').getAttribute('lang'), language);
      if (brand.tagline) {
        assert.equal(await page.locator('.brand-tagline').textContent(),
          brand.taglineTranslations[language] ?? brand.tagline);
      }
      const panel = page.locator('.panel-primary > .panel-heading').first();
      assert.equal(await panel.evaluate(node => getComputedStyle(node).backgroundColor), color);
      assert.equal(await page.locator('h1 span').textContent(), brand.name);
      assert(await page.locator('.brand-logo').evaluate(node => node instanceof HTMLImageElement && node.naturalWidth > 0));
      assert.equal(await page.locator('.brand-home').count(), brand.homepage ? 1 : 0);
      if (brand.homepage) {
        const link = page.getByRole('link', {name: brand.name + ' homepage'});
        assert.equal(await link.getAttribute('href'), brand.homepage);
        assert.equal(await link.getAttribute('rel'), 'noreferrer');
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await checkBrand();
    const upload = page.locator('#uploadBtn');
    await upload.waitFor();
    assert.equal(await upload.evaluate(node => getComputedStyle(node).backgroundColor), color);
    await upload.press('Enter');
    await page.locator(`a[href^="${url}"]:visible`).press('Enter');
    const entry = page.getByRole('button', {name: /browser-transfer\.bin/});
    await page.waitForURL(url + '*');
    await page.locator('#fileInput').waitFor({state: 'detached'});
    await entry.waitFor();
    await checkBrand();
    await page.setViewportSize({width: 1280, height: 800});
    const [download] = await Promise.all([page.waitForEvent('download'), entry.press('Enter')]);
    assert.equal(download.suggestedFilename(), name);
    assert.deepEqual(await fs.readFile(await download.path()), file);
    assert.deepEqual(errors, []);
    await page.close();
  }
};
