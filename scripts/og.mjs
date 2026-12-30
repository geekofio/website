import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const font = readFileSync('public/fonts/newsreader-latin.woff2').toString('base64');
const html = `<!doctype html>
<style>
  @font-face {
    font-family: 'Newsreader';
    src: url(data:font/woff2;base64,${font}) format('woff2');
    font-weight: 200 800;
  }
  body {
    margin: 0;
    width: 1200px;
    height: 630px;
    box-sizing: border-box;
    padding: 80px 96px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background: #f4efe6;
    color: #1b1a17;
    font-family: 'Newsreader', serif;
  }
  .name {
    padding-bottom: 28px;
    border-bottom: 2px solid #c9c1b1;
    font-size: 44px;
    font-weight: 600;
  }
  .line {
    max-width: 900px;
    font-size: 68px;
    font-weight: 500;
    line-height: 1.12;
    text-wrap: balance;
  }
</style>
<div class="name">geekofio</div>
<div class="line">An organization in which software agents will find work and people will be paid to do it.</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og.png' });
await browser.close();
