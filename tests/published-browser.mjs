import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright-core';

const {CTGC_PUBLISHED_URL,CTGC_PUBLISHED_WORKER,CTGC_DEMO_KEY,CHROMIUM} = process.env;
assert.ok(CTGC_PUBLISHED_URL&&CTGC_PUBLISHED_WORKER&&CTGC_DEMO_KEY,'Falta configuración de verificación.');
const browser = await chromium.launch({executablePath:CHROMIUM,headless:true,args:['--no-sandbox']});

async function login(context,url) {
  const page = await context.newPage();
  await page.goto(url);
  const response = page.waitForResponse(result=>result.url()===CTGC_PUBLISHED_WORKER+'/api/demo'&&
    result.request().method()==='GET',{timeout:20000});
  await page.getByLabel('Código de la demostración').fill(CTGC_DEMO_KEY);
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
  assert.equal((await response).status(),200);
  return page;
}

try {
  const mobile = await (await browser.newContext(devices['Pixel 7'])).newPage();
  await mobile.goto(new URL('#mesa/mesa',CTGC_PUBLISHED_URL).href);
  assert.equal(await mobile.getByLabel('Código de la demostración').count(),0);
  await mobile.getByRole('heading',{name:'Carta de mesa'}).waitFor();
  await mobile.getByText('Mesa identificada por QR').waitFor();
  const desktop = await login(await browser.newContext(),CTGC_PUBLISHED_URL);
  await desktop.getByRole('button',{name:'Aplicaciones',exact:true}).click();
  await desktop.getByRole('button',{name:'Gastronomía',exact:true}).click();
  await desktop.getByRole('button',{name:'Chef / KDS',exact:true}).click();
  await desktop.getByRole('heading',{name:'Chef / KDS',exact:true}).waitFor();
  console.log('La versión publicada abrió la mesa y cocina en sesiones independientes del Worker.');
} finally {
  await browser.close();
}
