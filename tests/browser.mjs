import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const url=process.env.CTGC_URL??'http://127.0.0.1:3000/';
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM??'/usr/bin/chromium',
  headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']
});
try{
  const context=await browser.newContext({viewport:{width:1440,height:920}});
  const page=await context.newPage();
  const errors=[];
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  const choose=(p,role)=>p.getByLabel('Cambiar aplicación').selectOption(role);
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
  await page.goto(url);
  await page.locator('[data-pin="golf"]').waitFor();
  await page.locator('[data-pin="tenis"]').click();
  await page.getByRole('heading',{name:'Tenis exterior',exact:true}).waitFor();
  const mirror=await context.newPage();
  await page.bringToFront();
  await mirror.goto(url);
  await choose(mirror,'sports');
  await choose(page,'sports');
  await Promise.all([page.getByLabel('Instalación').selectOption('tenis'),mirror.getByLabel('Instalación').selectOption('tenis')]);
  const results=await Promise.all([page,mirror].map(async p=>{
    await click(p,'Confirmar reserva');
    await p.getByRole('status').waitFor();
    return p.getByRole('status').textContent();
  }));
  assert.deepEqual(results.sort(),['Existe una reserva incompatible.','Reserva confirmada'].sort());
  await mirror.getByText('Reserva de socio',{exact:false}).last().waitFor();
  await choose(page,'maintenance');
  await page.getByLabel('Descripción').fill('Prueba de bloqueo');
  await page.getByLabel('Instalación').selectOption('tenis');
  await page.getByLabel('Bloquear disponibilidad').check();
  await click(page,'Crear tarea');
  await mirror.getByText('Afectada',{exact:true}).waitFor();
  const task=page.locator('.row').filter({hasText:'Prueba de bloqueo'});
  for(const name of ['Iniciar','Enviar a inspección','Cerrar tras inspección'])await task.getByRole('button',{name,exact:true}).click();
  await mirror.getByText('Confirmada',{exact:true}).last().waitFor();
  await choose(page,'member');
  await page.locator('.tabs').getByRole('button',{name:'Gastronomía',exact:true}).click();
  await click(page,'Agregar al pedido');
  await click(page,'Enviar a cocina');
  await choose(page,'kitchen');
  await click(page,'Activar sonido');
  await click(page,'Iniciar');
  await click(page,'Marcar listo');
  await choose(page,'waiter');
  await click(page,'Confirmar entrega');
  await choose(page,'pos');
  await page.getByRole('button',{name:/Liquidar/}).click();
  await page.getByText('Liquidado',{exact:true}).waitFor();
  await page.reload();
  await choose(page,'finance');
  await page.getByText('Venta gastronómica',{exact:true}).waitFor();
  await choose(page,'security');
  await page.locator('video').first().waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('video')].every(v=>v.readyState>=1));
  await click(page,'Emitir observación');
  await click(page,'Confirmar y asignar');
  await page.getByText('Atender · Conteo anónimo',{exact:true}).waitFor();
  for(const r of ['ops','member','manager','membership','finance','hr','food','waiter','kitchen','pos','purchase','sports','events','cleaning','maintenance','security']){
    await choose(page,r);
    assert.ok(await page.locator('h1').textContent());
  }
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await mobile.goto(url);
  await mobile.getByRole('heading',{name:'Club Operations Center'}).waitFor();
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(errors,[]);
  console.log('Chromium: gemelo 3D, 16 perfiles, reservas concurrentes entre pestañas, bloqueo y reapertura, pedido y cobro, recarga, vídeo CCTV y vista móvil.');
}finally{await browser.close();}
