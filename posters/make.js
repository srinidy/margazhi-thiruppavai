// Makes the daily WhatsApp-status posters from ../pasurams.js
// node posters/make.js 6      -> day 6        node posters/make.js all  -> days 1..30
const {chromium} = require('playwright'), path = require('path');
(async () => {
  const arg = process.argv[2] || '1';
  const days = arg === 'all' ? [...Array(30)].map((_, i) => i + 1) : arg.split(',').map(Number);
  const b = await chromium.launch();
  const p = await b.newPage({viewport: {width: 540, height: 960}, deviceScaleFactor: 2});
  for (const d of days) {
    await p.goto('file://' + path.join(__dirname, 'poster.html') + '?d=' + d);
    await p.waitForSelector('body[data-ready]', {timeout: 20000}); await p.waitForTimeout(300);
    const f = path.join(__dirname, `thiruppavai-day-${String(d).padStart(2, '0')}.png`);
    await p.screenshot({path: f}); console.log(d, f);
  }
  await b.close();
})();
