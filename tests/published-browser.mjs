import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright-core';

const {CTGC_PUBLISHED_URL,CTGC_DEMO_KEY,CHROMIUM} = process.env;
assert.ok(CTGC_PUBLISHED_URL&&CTGC_DEMO_KEY,'Falta configuración de verificación.');
const releaseUrl=new URL('ctgc-release.json',CTGC_PUBLISHED_URL);
if(process.env.CTGC_EXPECTED_REVISION)releaseUrl.searchParams.set('revision',process.env.CTGC_EXPECTED_REVISION);
const release=await fetch(releaseUrl,{signal:AbortSignal.timeout(12000),redirect:'error',cache:'no-store'});
assert.equal(release.status,200);
const {worker,revision}=await release.json();
assert.equal(worker,'https://ctgc-demo-api.drbrownlabs.workers.dev','La versión publicada debe usar el Worker autorizado de CTGC.');
if(process.env.CTGC_PUBLISHED_WORKER)assert.equal(worker,process.env.CTGC_PUBLISHED_WORKER);
if(process.env.CTGC_EXPECTED_REVISION)assert.equal(revision,process.env.CTGC_EXPECTED_REVISION);
const browser = await chromium.launch({executablePath:CHROMIUM,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});

async function login(context,url) {
  const page = await context.newPage();
  await page.goto(url);
  const response = page.waitForResponse(result=>result.url()===worker+'/api/demo'&&
    result.request().method()==='GET',{timeout:20000});
  await page.getByLabel('Código de la demostración').fill(CTGC_DEMO_KEY);
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
  assert.equal((await response).status(),200);
  return page;
}

async function choose(page,familyName,appName) {
  await page.getByRole('button',{name:'Aplicaciones',exact:true}).click();
  const menu=page.getByRole('dialog',{name:'Aplicaciones del club'});
  await menu.getByRole('button',{name:familyName,exact:true}).click();
  await menu.getByRole('button',{name:appName,exact:true}).click();
  await page.getByRole('heading',{name:appName,exact:true}).waitFor();
}
async function verifyWidth(page) {
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'El contenido desborda el viewport.');
}
try {
  const mobile = await (await browser.newContext(devices['Pixel 7'])).newPage();
  await mobile.goto(new URL('#mesa/mesa',CTGC_PUBLISHED_URL).href);
  assert.equal(await mobile.getByLabel('Código de la demostración').count(),0);
  await mobile.getByRole('heading',{name:'Carta de mesa'}).waitFor();
  await mobile.getByText('Mesa identificada por QR').waitFor();
  await verifyWidth(mobile);
  const desktop = await login(await browser.newContext({viewport:{width:1440,height:900}}),CTGC_PUBLISHED_URL);
  await desktop.locator('[data-pin="tenis"]').waitFor();
  await desktop.locator('canvas').first().waitFor();
  await desktop.getByLabel('Enfocar instalación').selectOption('tenis');
  await desktop.getByRole('heading',{name:'Ficha de instalación',exact:true}).waitFor();
  await choose(desktop,'Gastronomía','Chef / KDS');
  await verifyWidth(desktop);
  const tablet=await login(await browser.newContext({viewport:{width:820,height:1180},hasTouch:true,isMobile:true}),CTGC_PUBLISHED_URL);
  await choose(tablet,'Gastronomía','Caja / POS');
  await verifyWidth(tablet);
  console.log('La versión publicada abrió la mesa, el gemelo 3D, cocina y caja en móvil, escritorio y tablet emulados.');
} finally {
  await browser.close();
}
