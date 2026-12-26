'use strict';
/* global HTMLImageElement, document, innerWidth, getComputedStyle */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');

/** @param {string} url @param {ReturnType<import('../scripts/brand').readBrand>} brand */
module.exports = async function browserTransfer(url, brand) {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({viewport: {width: 375, height: 760}, locale: 'en-US'});
    page.setDefaultTimeout(15000);
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    const file = Buffer.from([0, 65, 255, 66, 0]);
    const name = 'browser-transfer.bin';
    await page.locator('#fileInput').setInputFiles({name, mimeType: 'application/octet-stream', buffer: file});
    async function checkBrand() {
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
    const rgb = [1, 3, 5].map(i => parseInt(brand.primaryColor.slice(i, i + 2), 16));
    assert.equal(await upload.evaluate(node => getComputedStyle(node).backgroundColor), `rgb(${rgb.join(', ')})`);
    await upload.press('Enter');
    await page.locator(`a[href^="${url}"]:visible`).click();
    const entry = page.getByText(name, {exact: false}).first();
    await page.waitForURL(url + '*');
    await page.locator('#fileInput').waitFor({state: 'detached'});
    await entry.waitFor();
    await checkBrand();
    await page.setViewportSize({width: 1280, height: 800});
    const [download] = await Promise.all([page.waitForEvent('download'), entry.click()]);
    assert.equal(download.suggestedFilename(), name);
    assert.deepEqual(await fs.readFile(await download.path()), file);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
};
