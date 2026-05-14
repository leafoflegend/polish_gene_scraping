const puppeteer = require('puppeteer');
const fs = require('fs');
const { setTimeout } = require('timers/promises');   // <-- This fixes the error

const SURNAME = 'Szwajkowski';
const FROM = 1700;
const TO = 1950;
const TYPE = 'B';

const PROVINCES = [
  { name: 'Warszawa', code: '71wa' }
  // You can add the rest later once this works
];

async function scrapeProvince(browser, province) {
  const page = await browser.newPage();
  
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36');
  await page.setViewport({ width: 1366, height: 768 });

  const url = `https://geneteka.genealodzy.pl/index.php?op=gt&lang=eng&w=${province.code}&rid=${TYPE}&search_lastname=${SURNAME}&from_date=${FROM}&to_date=${TO}&bdm=${TYPE}`;

  console.log(`\n🔍 Loading ${province.name}...`);
  await page.goto(url, { waitUntil: 'networkidle2' });

  // Modern replacement for waitForTimeout
  await setTimeout(4000);                    // give JS/DataTables time to load
  await page.waitForSelector('table#table', { timeout: 15000 }).catch(() => {});
  await page.waitForSelector('table#table tbody tr', { timeout: 10000 }).catch(() => {});

  await setTimeout(2500);
  await page.evaluate(() => window.scrollBy(0, 400));

  const records = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('table#table tbody tr'));
    console.log(`[Browser] Found ${rows.length} rows`);

    return rows.map(row => {
      const cells = Array.from(row.querySelectorAll('td')).map(td => td.innerText.trim());
      if (cells.length < 6 || !cells[0]) return null;

      return {
        year: cells[0],
        record: cells[1],
        name: cells[2],
        surname: cells[3],
        father: cells[4],
        mother: cells[5],
        parish: cells[7] || '',
        remarks: cells[8] || ''
      };
    }).filter(Boolean);
  });

  console.log(`✅ ${province.name} → ${records.length} records`);

  if (records.length === 0) {
    const html = await page.content();
    fs.writeFileSync(`${province.code}_debug.html`, html);
    console.log(`   💾 Debug HTML saved → open ${province.code}_debug.html in browser`);
  }

  await page.close();
  return records.map(r => ({ ...r, province: province.name }));
}

(async () => {
  console.log(`Searching for "${SURNAME}" births ${FROM}-${TO}...\n`);

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled']
  });

  let allResults = [];
  for (const prov of PROVINCES) {
    const res = await scrapeProvince(browser, prov);
    allResults = allResults.concat(res);
    await setTimeout(2000);
  }

  await browser.close();

  console.log(`\n🎉 TOTAL RECORDS: ${allResults.length}`);

  if (allResults.length > 0) {
    allResults.sort((a, b) => parseInt(b.year || 0) - parseInt(a.year || 0));
    fs.writeFileSync('szwajkowski_warszawa_results.json', JSON.stringify(allResults, null, 2));
    console.log('📁 Saved to szwajkowski_warszawa_results.json');
  }
})();
