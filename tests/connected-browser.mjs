import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';
import {chromium,devices} from 'playwright-core';

const folder = await mkdtemp(join(tmpdir(),'ctgc-worker-test-'));
const frontend = 'http://127.0.0.1:4310';
const access = randomBytes(32).toString('base64url');
const coreToken = process.env.CTGC_TEST_CORE_TOKEN ?? randomBytes(32).toString('base64url');
const pairedOrigin='https://ctgc-test-origin.trycloudflare.com';
const pairNonce='01'.repeat(16);
const pairKey=createHmac('sha256',coreToken).update('ctgc-core-pair/v1').digest();
const linkedToken=createHmac('sha256',pairKey).update('ctgc-core-data/v1\n'+pairNonce).digest('hex');
let linkedRequests=0;
const delivered = [];
const attempts = new Map();
const testRetry = process.env.CTGC_TEST_OUTBOX_RETRY==='1';
let failedBatch;
const bundle = resolve(process.argv[2]);
const worker = new Miniflare(convertV4MiniflareOptions({
  resourcePersistencePath:join(folder,'storage'),
  modules:true,modulesRoot:dirname(bundle),scriptPath:bundle,compatibilityDate:'2026-10-01',
  compatibilityFlags:['fetch_redirect_error'],
  durableObjects:{CTGC:{className:'ClubDemo',useSQLite:true}},
  bindings:{CTGC_FRONTEND_ORIGIN:frontend,CTGC_DEMO_KEY:access,
    CTGC_ENTITY_ORIGIN:'https://ctgc-core.test',CTGC_ENTITY_TOKEN:coreToken,CTGC_ENTITY_SPACE:'ctgc'},
  outboundService:async request=>{
    const url = new URL(request.url);
    if(url.origin===pairedOrigin){
      assert.equal(request.headers.get('Authorization'),'Bearer '+linkedToken);
      linkedRequests++;
    }else{
      assert.equal(url.host,'ctgc-core.test');
      assert.equal(request.headers.get('Authorization'),'Bearer '+coreToken);
    }
    if (url.pathname==='/v1/entityization') {
      const batch=await request.clone().json();
      attempts.set(batch.request_id,(attempts.get(batch.request_id)??0)+1);
      if (testRetry&&!failedBatch) {
        failedBatch=batch.request_id;
        return new Response(null,{status:503});
      }
      delivered.push(batch);
    }
    if (process.env.CTGC_TEST_CORE_HTTP) {
      const next = new URL(url.pathname+url.search,process.env.CTGC_TEST_CORE_HTTP);
      assert.equal(next.hostname,'127.0.0.1');
      return fetch(new Request(next,request));
    }
    if (url.pathname==='/v1/context/status') return Response.json({space:'ctgc'});
    if (url.pathname==='/v1/entityization') {
      const batch = delivered.at(-1);
      return Response.json({entities:batch.entities.map(e=>e.key),
        relations:batch.relations.map((_,i)=>'relation-'+i)},{status:201});
    }
    if (url.pathname.endsWith('/graph')) {
      const id=decodeURIComponent(url.pathname.split('/')[3]);
      const nodes=new Map();
      const edges=new Map();
      for(const batch of delivered){
        for(const entity of batch.entities)nodes.set(entity.key,{id:entity.key,type:entity.type,attributes:entity.attributes});
        for(const {source,target,type} of batch.relations){
          if(source.key!==id&&target.key!==id)continue;
          edges.set(JSON.stringify([source,target,type]),{type,source_id:source.key,target_id:target.key});
        }
      }
      return Response.json({nodes:[...nodes.values()],edges:[...edges.values()]});
    }
    const entityPath=url.pathname.match(/^\/v1\/entities\/([^/]+)$/);
    if(entityPath){
      const id=decodeURIComponent(entityPath[1]);
      const entity=delivered.findLast(batch=>batch.entities.some(item=>item.key===id))?.entities.find(item=>item.key===id);
      if(entity)return Response.json({id,type:entity.type,attributes:entity.attributes,state:entity.state});
    }
    return new Response(null,{status:404});
  }
}));
let browser,preview;
try {
  const workerUrl = (await worker.ready).origin;
  const request = (path,options)=>fetch(workerUrl+path,options);
  assert.equal((await request('/api/demo')).status,401);
  assert.equal((await request('/api/demo',{headers:{Origin:'https://example.test'}})).status,403);
  const headers = {Authorization:'Bearer '+access,'Content-Type':'application/json'};
  const coreStatus=await request('/api/demo/core',{headers});
  assert.deepEqual(await coreStatus.json(),{space:'ctgc',connected:true});
  const build = spawnSync(process.execPath,['node_modules/vite/bin/vite.js','build','--outDir',join(folder,'dist')],{
    env:{...process.env,VITE_CTGC_WORKER_URL:workerUrl},stdio:'inherit'
  });
  assert.equal(build.status,0);
  preview = spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--outDir',join(folder,'dist'),
    '--host','127.0.0.1','--port','4310','--strictPort'],{stdio:'ignore'});
  let running = false;
  for (let i=0;i<30&&!running;i++) {
    try { running=(await fetch(frontend)).ok; } catch { await delay(150); }
  }
  assert.ok(running,'La interfaz compilada está disponible.');
  browser=await chromium.launch({executablePath:process.env.CHROMIUM??'/usr/bin/chromium',
    headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
  const page = await (await browser.newContext(devices['Pixel 7'])).newPage();
  const kitchen = await (await browser.newContext({viewport:{width:1440,height:920}})).newPage();
  async function login(tab,url) {
    await tab.goto(url);
    await tab.getByLabel('Código de la demostración').fill(access);
    await tab.getByRole('button',{name:'Entrar',exact:true}).click();
  }
  await page.goto(frontend+'/#mesa/mesa');
  await page.getByRole('heading',{name:'Carta de mesa'}).waitFor();
  assert.equal(await page.getByLabel('Código de la demostración').count(),0);
  assert.equal(await page.getByRole('button',{name:'Aplicaciones',exact:true}).count(),0);
  await login(kitchen,frontend);
  await kitchen.getByRole('button',{name:'Aplicaciones',exact:true}).click();
  await kitchen.getByRole('button',{name:'Gastronomía',exact:true}).click();
  await kitchen.getByRole('button',{name:'Chef / KDS',exact:true}).click();
  await page.getByLabel('Qué te apetece').selectOption('Entradas');
  await page.getByLabel('Vegetariano').check();
  await page.getByRole('button',{name:'Ver sugerencia · Empanadas de queso',exact:true}).waitFor();
  await page.getByLabel('Categoría de la carta').selectOption('Entradas');
  await page.getByRole('button',{name:'Carta visual',exact:true}).click();
  const story=page.getByRole('dialog',{name:'Carta visual'});
  await story.getByRole('heading',{name:'Empanadas de queso',exact:true}).waitFor();
  await story.getByRole('button',{name:'Ver sobre la mesa',exact:true}).click();
  const previewDish=page.getByRole('dialog',{name:'Empanadas de queso',exact:true});
  await previewDish.getByRole('button',{name:'Ver con mi cámara',exact:true}).click();
  await previewDish.getByRole('button',{name:'Cerrar cámara',exact:true}).waitFor();
  await previewDish.getByRole('button',{name:'Cerrar vista de plato',exact:true}).click();
  await page.getByLabel('Categoría de la carta').selectOption('');
  await page.locator('.menu article').filter({has:page.getByRole('heading',{name:'Lomo del Hoyo 19',exact:true})})
    .getByRole('button',{name:'Agregar al pedido',exact:true}).click();
  await page.getByRole('button',{name:'Enviar a cocina',exact:true}).click();
  await kitchen.getByRole('button',{name:'Iniciar',exact:true}).click();
  await kitchen.getByRole('button',{name:'Marcar listo',exact:true}).click();
  await page.getByText('Listo',{exact:true}).first().waitFor();
  const second = await request('/api/demo/tables/mesa/session',{method:'POST'});
  assert.equal(second.status,201);
  const {key:guestKey}=await second.json();
  const guestHeaders={Authorization:'Bearer '+guestKey,'Content-Type':'application/json'};
  const scoped = await (await request('/api/demo',{headers:guestHeaders})).json();
  assert.ok(scoped.world.entities.steak);
  for(const privateId of ['ctgc','m1','mesa2','fruits','cam-tenis']) assert.equal(scoped.world.entities[privateId],undefined);
  assert.equal(Object.values(scoped.world.entities).some(entity=>entity.type==='order'),false);
  const root = await (await request('/api/demo',{headers})).json();
  const orderId=Object.values(root.world.entities).find(entity=>entity.type==='order').id;
  const guestAction=(role,action,data)=>request('/api/demo/actions',{method:'POST',headers:guestHeaders,
    body:JSON.stringify({id:randomUUID(),role,action,data,context:{memberId:'m1',tableId:'mesa2'}})});
  assert.equal((await guestAction('manager','budget',{name:'Fuera de ámbito',amount:10})).status,403);
  assert.equal((await guestAction('member','requestBill',{id:orderId,method:'Efectivo'})).status,403);
  assert.equal((await guestAction('member','service',{table:'mesa2',name:'Solicitar mesero'})).status,403);
  assert.equal((await request('/api/demo/core',{headers:guestHeaders})).status,403);
  const action = (role,verb,data,context)=>request('/api/demo/actions',{method:'POST',headers,
    body:JSON.stringify({id:randomUUID(),role,action:verb,data,context})});
  assert.equal((await action('waiter','deliver',{id:orderId})).status,200);
  const split = {id:orderId,parts:2,firstAmount:1000,method:'Efectivo',secondMethod:'Tarjeta simulada'};
  const paid = await Promise.all([action('pos','pay',split),action('pos','pay',split)]);
  assert.deepEqual(paid.map(response=>response.status).sort(),[200,409]);
  const settlement = await paid.find(response=>response.ok).json();
  const receipt = Object.values(settlement.world.entities).find(entity=>entity.type==='receipt'&&entity.order===orderId);
  assert.deepEqual(receipt.parts,[1000,890]);
  await page.getByText('Liquidado',{exact:true}).first().waitFor();
  const start = '2027-07-13T16:00:00Z';
  const command = {role:'sports',action:'reserve',data:{site:'tenis',start,duration:60}};
  const send = id=>request('/api/demo/actions',{method:'POST',headers,body:JSON.stringify({...command,id})});
  const ids = [randomUUID(),randomUUID()];
  const outcomes = await Promise.all(ids.map(send));
  assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,409]);
  const reserved = outcomes.findIndex(outcome=>outcome.ok);
  const {world}=await outcomes[reserved].json();
  const repeat=await send(ids[reserved]);
  assert.equal((await repeat.json()).world.revision,world.revision);
  await page.reload();
  await page.getByText('Liquidado',{exact:true}).first().waitFor();
  console.log('Mesa y cocina en dos sesiones independientes, reservas concurrentes, recarga y proyección al Core verificadas.');
  const addGrant = (token,name,unit,role)=>request('/api/demo/participants/invite',{method:'POST',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({name,unit,role})});
  const accept = token=>request('/api/demo/participants/accept',{method:'POST',headers:{Authorization:'Bearer '+token}});
  const grant = await (await addGrant(access,'Responsable de Gastronomía','gastronomy','manager')).json();
  const manager = await (await accept(grant.key)).json();
  assert.equal((await accept(grant.key)).status,401);
  const hoyo = await (await addGrant(manager.key,'Responsable de Hoyo 19','restaurant-hoyo','manager')).json();
  const assigned = await (await accept(hoyo.key)).json();
  assert.equal((await addGrant(assigned.key,'Fuera de ámbito','restaurant-snack','food')).status,403);
  assert.equal((await addGrant(assigned.key,'Fuera de ámbito','tennis-team','sports')).status,403);
  const cook = await (await addGrant(assigned.key,'Chef de Hoyo 19','restaurant-hoyo','kitchen')).json();
  const cookPage = await (await browser.newContext()).newPage();
  await cookPage.goto(frontend);
  await cookPage.getByLabel('Código de la demostración').fill(cook.key);
  await cookPage.getByRole('button',{name:'Entrar',exact:true}).click();
  await cookPage.getByRole('heading',{name:'Chef / KDS',exact:true}).waitFor();
  assert.equal(await cookPage.getByRole('button',{name:'Aplicaciones',exact:true}).count(),0);
  assert.deepEqual(await cookPage.getByLabel('Establecimiento').locator('option').allTextContents(),['Hoyo 19']);
  const snack = await (await addGrant(manager.key,'Administrador del Snack Bar','restaurant-snack','food')).json();
  const snackActor = await (await accept(snack.key)).json();
  const scopedRequest = (actor,path='/api/demo',data)=>request(path,{
    method:data?'POST':'GET',
    headers:{Authorization:'Bearer '+actor.key,'Content-Type':'application/json'},
    body:data?JSON.stringify(data):undefined
  });
  const snackView = await (await scopedRequest(snackActor)).json();
  assert.equal(snackView.world.entities.steak,undefined);
  assert.ok(snackView.world.entities.fruits);
  const changePrice = (actor,id,role='food')=>scopedRequest(actor,'/api/demo/actions',{
    id:randomUUID(),role,action:'menu',data:{id,price:800},context:{unitId:'ctgc'}
  });
  assert.equal((await changePrice(snackActor,'steak')).status,403);
  assert.equal((await changePrice(snackActor,'fruits','manager')).status,403);
  assert.equal((await changePrice(snackActor,'fruits')).status,200);
  const secondGrant=await request('/api/demo/participants/assign',{method:'POST',headers,body:JSON.stringify({
    person:snackActor.participant.id,unit:'restaurant-hoyo',role:'food'
  })});
  assert.equal(secondGrant.status,201);
  const {id:secondScope}=await secondGrant.json();
  assert.equal((await scopedRequest(snackActor,'/api/demo/participants/switch',{id:hoyo.id})).status,403);
  const foodPage=await (await browser.newContext()).newPage();
  await foodPage.goto(frontend);
  await foodPage.getByLabel('Código de la demostración').fill(snackActor.key);
  await foodPage.getByRole('button',{name:'Entrar',exact:true}).click();
  await foodPage.getByLabel('Establecimiento').locator('option',{hasText:'Snack Bar de Tenis'}).waitFor({state:'attached'});
  await foodPage.getByLabel('Ámbito activo').selectOption(secondScope);
  await foodPage.getByLabel('Establecimiento').locator('option',{hasText:'Hoyo 19'}).waitFor({state:'attached'});
  assert.deepEqual(await foodPage.getByLabel('Establecimiento').locator('option').allTextContents(),['Hoyo 19']);
  assert.equal((await request('/api/demo/participants/revoke',{method:'POST',headers,body:JSON.stringify({id:secondScope})})).status,200);
  await foodPage.getByLabel('Establecimiento').locator('option',{hasText:'Snack Bar de Tenis'}).waitFor({state:'attached'});

  assert.equal((await scopedRequest(manager,'/api/demo/participants/revoke',{id:hoyo.id})).status,200);
  await cookPage.getByLabel('Código de la demostración').waitFor();
  assert.equal((await scopedRequest(snackActor)).status,200);
  const department=await action('manager','newUnit',{parent:'ctgc',name:'Servicios de prueba'});
  assert.equal(department.status,200);
  const dept=(await department.json()).world.events[0].subject;
  const deptInvite=await (await addGrant(access,'Responsable de servicios',dept,'manager')).json();
  const deptActor=await (await accept(deptInvite.key)).json();
  const scopedAction=(actor,role,verb,data)=>scopedRequest(actor,'/api/demo/actions',{
    id:randomUUID(),role,action:verb,data
  });
  assert.equal((await scopedAction(deptActor,'manager','newUnit',{parent:dept,name:'Coordinación'})).status,200);
  assert.equal((await scopedAction(deptActor,'manager','newUnit',{parent:'gastronomy',name:'No autorizada'})).status,403);
  const trainerInvite=await (await addGrant(access,'Entrenador de Tenis','tennis-team','sports')).json();
  const trainer=await (await accept(trainerInvite.key)).json();
  const classInput={site:'tenis',staff:'coach-tenis',name:'Clase introductoria',kind:'Clase',
    start:'2027-07-13T18:00:00Z',duration:60,guests:4};
  assert.equal((await scopedAction(trainer,'sports','schedule',{...classInput,staff:'e1'})).status,403);
  assert.equal((await scopedAction(trainer,'sports','schedule',{...classInput,site:'golf'})).status,403);
  const scheduled=await scopedAction(trainer,'sports','schedule',classInput);
  assert.equal(scheduled.status,200);
  const lesson=(await scheduled.json()).world.events[0].subject;

  const reservation = world.events[0].subject;
  const observed = await action('security','observe',{camera:'cam-tenis',kind:'Conteo anónimo',value:16});
  assert.equal(observed.status,200);
  const observationId=(await observed.json()).world.events[0].subject;
  const confirmed=await action('security','confirm',{id:observationId,department:'Mantenimiento',blocking:true});
  assert.equal(confirmed.status,200);
  const incident=(await confirmed.json()).world;
  const task=Object.values(incident.entities).find(entity=>entity.observation===observationId);
  assert.equal(incident.entities[reservation].state,'Afectada');
  for(let step=0;step<3;step++)assert.equal((await action('maintenance','advance',{id:task.id})).status,200);
  const recovery=(await (await request('/api/demo',{headers})).json()).world;
  assert.equal(recovery.entities[reservation].state,'Confirmada');
  assert.equal(recovery.entities[observationId].state,'Resuelta');
  async function perform(role,verb,data,context) {
    const response=await action(role,verb,data,context);
    const result=await response.json();
    assert.equal(response.status,200,verb+' · '+(result.error??''));
    return result.world;
  }
  const member={memberId:'m1'};
  const wedding=await perform('member','weddingRequest',{
    site:'salon',name:'Matrimonio de prueba',start:'2027-07-15T19:30:00-05:00',duration:240,guests:120
  },member);
  const requestId=wedding.events[0].subject;
  const venueStaff=await scopedActor('Coordinación de Eventos','events-team','events');
  assert.equal((await scopedAction(venueStaff,'events','quoteWedding',{
    id:requestId,budget:1500,contract:'CTGC-DEMO',catering:'Cena',dish:'fruits2',servings:8
  })).status,200);
  assert.equal((await scopedAction(venueStaff,'events','reserve',{
    site:'tenis',start:'2027-07-15T19:30:00-05:00',duration:60,guests:2
  })).status,403);
  const contracted=await perform('member','acceptWedding',{id:requestId},member);
  const eventId=contracted.events[0].subject;
  const eventRecords=Object.values(contracted.entities).filter(entity=>entity.event===eventId);
  const attendee=await scopedAction(venueStaff,'events','eventGuest',{id:eventId,name:'Invitado de matrimonio'});
  assert.equal(attendee.status,200);
  const attendeeWorld=(await attendee.json()).world;
  const attendeeId=attendeeWorld.events[0].subject;
  const accessCode=attendeeWorld.entities[attendeeId].code;
  const guard=await scopedActor('Guardia de recepción','spatial-unit','security');
  assert.equal((await scopedAction(guard,'security','access',{code:accessCode,direction:'entrada'})).status,200);
  assert.equal((await scopedAction(guard,'security','access',{code:accessCode,direction:'entrada'})).status,409);
  assert.equal((await scopedAction(guard,'security','access',{code:accessCode,direction:'salida'})).status,200);
  const setup=await scopedAction(venueStaff,'events','eventTask',{
    id:eventId,name:'Montaje del salón',department:'Eventos',procedure:'Montaje'
  });
  assert.equal(setup.status,200);
  const setupWorld=(await setup.json()).world;
  const setupId=setupWorld.events[0].subject;
  eventRecords.push(setupWorld.entities[setupId]);

  const purchase=eventRecords.find(entity=>entity.type==='purchase');
  assert.equal(purchase.site,'bodega');
  const weddingBuyer=await scopedActor('Bodega de catering','finance-unit','purchase');
  const tennisBuyer=await scopedActor('Compras de Tenis','tennis-team','purchase');
  const receiptInput={id:purchase.id,qty:purchase.qty};
  assert.equal((await scopedAction(tennisBuyer,'purchase','receive',receiptInput)).status,403);
  const concurrentReceipts=await Promise.all([scopedAction(weddingBuyer,'purchase','receive',receiptInput),
    scopedAction(weddingBuyer,'purchase','receive',receiptInput)]);
  assert.deepEqual(concurrentReceipts.map(response=>response.status).sort(),[200,409]);
  const receiptWorld=(await concurrentReceipts.find(response=>response.ok).json()).world;
  assert.equal(Object.values(receiptWorld.entities).find(entity=>entity.type==='movement'&&entity.source===purchase.id).site,'bodega');
  assert.equal(receiptWorld.entities[purchase.stock].qty,purchase.qty);
  const catering=await perform('food','catering',{id:eventId});
  const cateringOrder=catering.events[0].subject;
  await perform('kitchen','prepare',{id:cateringOrder,line:'0'});
  await perform('kitchen','ready',{id:cateringOrder,line:'0'});
  await perform('waiter','deliver',{id:cateringOrder});
  const entries=eventRecords.filter(entity=>entity.type==='entry');
  for(const entry of entries)await perform('finance','settle',{id:entry.id});
  const expenses=await perform('finance','journal',{name:'Montaje simulado',amount:25,event:eventId});
  const expense=expenses.entities[expenses.events[0].subject];
  assert.equal(expense.site,'salon');
  assert.equal(expense.amount,-2500);
  const roles={'Eventos':'events','Gastronomía':'food','Recursos humanos':'hr','Compras':'purchase',
    'Limpieza':'cleaning','Contabilidad':'finance'};
  for(const task of eventRecords.filter(entity=>entity.type==='task')){
    const role=roles[task.department];
    if(role==='hr')await perform('hr','assign',{id:task.id,staff:'e2'});
    for(let step=0;step<3;step++)await perform(role,'advance',{id:task.id});
  }
  const closure=await scopedAction(venueStaff,'events','eventClose',{id:eventId});
  assert.equal(closure.status,200);
  const eventClosed=(await closure.json()).world;
  assert.equal(eventClosed.entities[eventId].state,'Cerrado');
  const eventReservation=eventRecords.find(entity=>entity.type==='reservation');
  assert.equal(eventClosed.entities[eventReservation.id].state,'Completada');
  assert.ok(Object.values(eventClosed.entities).some(entity=>entity.type==='movement'&&entity.event===eventId&&entity.cost===960));
  async function scopedActor(name,unit,role) {
    const issued=await addGrant(access,name,unit,role);
    assert.equal(issued.status,201);
    const invite=await issued.json();
    const joined=await accept(invite.key);
    assert.equal(joined.status,200);
    return joined.json();
  }
  const lookout=await scopedActor('Vigilancia local','tennis-team','security');
  const surveillance=(await (await scopedRequest(lookout)).json()).world;
  assert.ok(surveillance.entities['cam-tenis']);
  assert.equal(surveillance.entities['cam-acceso'],undefined);
  assert.equal(surveillance.entities.m1,undefined);
  assert.equal((await scopedAction(lookout,'security','observe',{camera:'cam-acceso',kind:'Ocupación',value:4})).status,403);
  const service=await scopedActor('Mantenimiento de Tenis','tennis-team','maintenance');
  assert.equal((await scopedAction(service,'maintenance','task',{name:'Revisión fuera de ámbito',site:'piscina'})).status,403);
  assert.equal((await scopedAction(service,'maintenance','task',{name:'Revisión de red',site:'tenis'})).status,200);
  const cleaner=await scopedActor('Limpieza de Eventos','events-team','cleaning');
  assert.equal((await scopedAction(cleaner,'cleaning','task',{name:'Limpieza de salón',site:'salon'})).status,200);
  const personnel=await scopedActor('Asistencia de Tenis','tennis-team','hr');
  assert.equal((await scopedAction(personnel,'hr','staff',{id:'e2'})).status,403);
  assert.equal((await scopedAction(personnel,'hr','staff',{id:'coach-tenis'})).status,200);
  const accounts=await scopedActor('Contabilidad de Hoyo 19','restaurant-hoyo','finance');
  const financeView=(await (await scopedRequest(accounts)).json()).world;
  assert.ok(financeView.entities[receipt.id]);
  assert.equal(financeView.entities['cam-hoyo'],undefined);
  assert.equal(financeView.entities[expense.id],undefined);
  assert.equal((await scopedAction(accounts,'finance','journal',{name:'Fuera de ámbito',amount:10,event:eventId})).status,403);
  const repairInput={name:'Repuesto para red de Tenis',amount:35,task:task.id};
  assert.equal((await scopedAction(accounts,'finance','journal',repairInput)).status,403);
  const tennisAccounts=await scopedActor('Contabilidad de Tenis','tennis-team','finance');
  const tennisLedger=(await (await scopedRequest(tennisAccounts)).json()).world;
  assert.ok(tennisLedger.entities[task.id]);
  assert.equal(tennisLedger.entities[task.id].observation,undefined);
  assert.equal(tennisLedger.entities['cam-tenis'],undefined);
  assert.equal((await scopedAction(tennisAccounts,'finance','advance',{id:task.id})).status,403);
  const postedRepair=await scopedAction(tennisAccounts,'finance','journal',repairInput);
  assert.equal(postedRepair.status,200);
  const repairWorld=(await postedRepair.json()).world;
  const repairId=repairWorld.events[0].subject;
  assert.equal(repairWorld.entities[repairId].site,'tenis');
  assert.equal(repairWorld.entities[repairId].amount,-3500);
  const serviceWorld=(await (await scopedRequest(service)).json()).world;
  assert.equal(serviceWorld.entities[task.id].recordedExpenses,3500);
  assert.equal(serviceWorld.entities[repairId],undefined);
  assert.equal((await scopedAction(accounts,'finance','close',{})).status,200);
  const consolidated=(await (await request('/api/demo',{headers})).json()).world;
  assert.equal(consolidated.entities[expense.id].closed,undefined);
  assert.ok(Object.values(consolidated.entities).filter(entity=>entity.type==='entry'&&entity.source===orderId).every(entry=>entry.closed));
  async function memberAccess(id) {
    const issue=await request('/api/demo/participants/invite',{method:'POST',headers,
      body:JSON.stringify({unit:'ctgc',role:'member',member:id})});
    assert.equal(issue.status,201);
    const {key}=await issue.json();
    const joined=await accept(key);
    assert.equal(joined.status,200);
    return joined.json();
  }
  const ortega=await memberAccess('m1');
  const salazar=await memberAccess('m-juan');
  const velez=await memberAccess('m-pedro');
  const family=await scopedAction(ortega,'member','reserve',{
    site:'tenis',start:'2027-07-16T10:00:00-05:00',duration:60,participant:'m2'
  });
  assert.equal(family.status,200);
  const familyWorld=(await family.json()).world;
  assert.equal(familyWorld.entities[familyWorld.events[0].subject].member,'m2');
  assert.equal(familyWorld.entities['m-juan'].balance,undefined);
  assert.equal(familyWorld.entities['cam-tenis'],undefined);
  const familyReservationId=familyWorld.events[0].subject;
  assert.equal((await scopedAction(trainer,'sports','reserve',{
    site:'cubierta',start:'2027-07-16T10:00:00-05:00',duration:60
  })).status,200);
  const blockedCourt=await action('maintenance','task',{site:'tenis',name:'Inspección de superficie',blocking:true});
  assert.equal(blockedCourt.status,200);
  const blockedCourtTask=(await blockedCourt.json()).world.events[0].subject;
  const affectedFamily=(await (await scopedRequest(ortega)).json()).world.entities[familyReservationId];
  assert.equal(affectedFamily.state,'Afectada');
  const nextCourt=affectedFamily.alternatives[0];
  assert.equal(nextCourt.site,'cubierta');
  assert.equal(nextCourt.start,Date.parse('2027-07-16T11:00:00-05:00'));
  const replacement={id:familyReservationId,affectedSite:'tenis',site:nextCourt.site,start:new Date(nextCourt.start).toISOString(),duration:nextCourt.duration};
  assert.equal((await scopedAction(salazar,'member','reschedule',replacement)).status,409);
  const bookingPage=await (await browser.newContext(devices['Pixel 7'])).newPage();
  await bookingPage.goto(frontend);
  await bookingPage.getByLabel('Código de la demostración').fill(ortega.key);
  await bookingPage.getByRole('button',{name:'Entrar',exact:true}).click();
  await bookingPage.getByRole('button',{name:'Ver alternativas',exact:true}).click();
  const alternatives=bookingPage.locator('[data-section="Alternativas para la reserva"]');
  await alternatives.getByText('Tenis cubierto',{exact:true}).first().waitFor();
  await alternatives.getByRole('button',{name:'Cambiar reserva',exact:true}).first().click();
  await bookingPage.getByText('Reserva de socio · Tenis cubierto',{exact:true}).waitFor();
  await bookingPage.context().close();
  assert.equal((await scopedAction(ortega,'member','reschedule',replacement)).status,409);
  for(let step=0;step<3;step++)assert.equal((await action('maintenance','advance',{id:blockedCourtTask})).status,200);
  const rescheduledFamily=(await (await scopedRequest(ortega)).json()).world.entities[familyReservationId];
  assert.equal(rescheduledFamily.site,'cubierta');
  assert.equal(rescheduledFamily.member,'m2');
  assert.equal(rescheduledFamily.state,'Confirmada');
  const enrollment=await scopedAction(ortega,'member','enroll',{id:lesson,participant:'m2'});
  assert.equal(enrollment.status,200);
  const attendance=(await enrollment.json()).world.events[0].subject;
  assert.equal((await scopedAction(trainer,'sports','attend',{id:attendance,status:'Asistió'})).status,200);
  const updatedAgenda=(await (await scopedRequest(ortega)).json()).world;
  assert.equal(updatedAgenda.entities[attendance].attendance,'Asistió');

  const golf=await scopedAction(ortega,'member','tee',{start:'2027-07-16T11:00:00-05:00',invited:['m-juan','m-pedro']});
  assert.equal(golf.status,200);
  const golfId=(await golf.json()).world.events[0].subject;
  const own=(await (await scopedRequest(salazar)).json()).world;
  const invite=Object.values(own.entities).find(entity=>entity.type==='teeInvite');
  assert.equal(invite.member,'m-juan');
  assert.equal(Object.values(own.entities).filter(entity=>entity.type==='teeInvite').length,1);
  assert.equal(Object.values(own.entities).find(entity=>entity.type==='reservation'&&entity.member==='m2'),undefined);
  assert.equal((await scopedAction(salazar,'member','teeReply',{id:invite.id,state:'Aceptada'})).status,200);
  const lunchInput={site:'hoyo',start:'2027-07-16T13:00:00-05:00',duration:90,guests:3,tee:golfId,participants:['m-juan','m-pedro']};
  assert.equal((await scopedAction(ortega,'member','dining',lunchInput)).status,409);
  assert.equal((await scopedAction(salazar,'member','dining',lunchInput)).status,409);
  const pedroAgenda=(await (await scopedRequest(velez)).json()).world;
  const pedroInvite=Object.values(pedroAgenda.entities).find(entity=>entity.type==='teeInvite');
  assert.equal((await scopedAction(velez,'member','teeReply',{id:pedroInvite.id,state:'Aceptada'})).status,200);
  const lunch=await scopedAction(ortega,'member','dining',lunchInput);
  assert.equal(lunch.status,200);
  const lunchWorld=(await lunch.json()).world;
  const meal=lunchWorld.entities[lunchWorld.events[0].subject];
  assert.deepEqual(meal.participants,['m1','m-juan','m-pedro']);
  const pedroLunch=(await (await scopedRequest(velez)).json()).world.entities[meal.id];
  assert.deepEqual(pedroLunch.participants,['m-pedro']);
  assert.equal(pedroLunch.start,meal.start);
  const dinner=await scopedAction(ortega,'member','dining',{
    site:'snack',start:'2027-07-16T19:30:00-05:00',duration:90,guests:3,participants:['m2']
  });
  assert.equal(dinner.status,200);
  const dinnerWorld=(await dinner.json()).world;
  assert.deepEqual(dinnerWorld.entities[dinnerWorld.events[0].subject].participants,['m1','m2']);
  const preset={table:meal.table,dining:meal.id,lines:[{id:'steak',qty:1,note:'Sin sal'}]};
  assert.equal((await scopedAction(salazar,'member','order',preset)).status,409);
  const planned=await scopedAction(ortega,'member','order',preset);
  assert.equal(planned.status,200);
  const plannedWorld=(await planned.json()).world;
  const order=plannedWorld.entities[plannedWorld.events[0].subject];
  assert.equal(order.state,'Programado');
  assert.equal(order.serviceAt,meal.start);
  const moved=await scopedAction(ortega,'member','rescheduleDining',{
    id:meal.id,start:'2027-07-16T13:15:00-05:00',duration:90,guests:3
  });
  assert.equal(moved.status,200);
  assert.equal((await moved.json()).world.entities[order.id].serviceAt,Date.parse('2027-07-16T13:15:00-05:00'));

  const memberOnly=await scopedAction(salazar,'pos','pay',{id:orderId,method:'Efectivo'});
  assert.equal(memberOnly.status,403);
  const memberPage=await (await browser.newContext()).newPage();
  await memberPage.goto(frontend);
  await memberPage.getByLabel('Código de la demostración').fill(salazar.key);
  await memberPage.getByRole('button',{name:'Entrar',exact:true}).click();
  await memberPage.getByRole('heading',{name:'Juan Salazar',exact:true}).waitFor();
  assert.equal(await memberPage.getByLabel('Perfil de socio de demostración').count(),0);
  await memberPage.getByText('Reserva de mesa · Hoyo 19',{exact:true}).waitFor();
  assert.equal(await memberPage.getByRole('button',{name:'Abrir mi carta',exact:true}).count(),0);
  const organizerPage=await (await browser.newContext()).newPage();
  await organizerPage.goto(frontend);
  await organizerPage.getByLabel('Código de la demostración').fill(ortega.key);
  await organizerPage.getByRole('button',{name:'Entrar',exact:true}).click();
  await organizerPage.getByLabel('Comida después de golf').selectOption(golfId);
  await organizerPage.getByRole('group',{name:'Socios de la salida'}).getByLabel('Juan Salazar').waitFor();
  await organizerPage.getByRole('group',{name:'Socios de la salida'}).getByLabel('Pedro Vélez').waitFor();
  await organizerPage.context().close();
  const frontDesk=await scopedActor('Membresías','community','membership');
  const roster=(await (await scopedRequest(frontDesk)).json()).world;
  assert.ok(roster.entities.m1);
  assert.equal(roster.entities['cam-tenis'],undefined);
  assert.equal((await scopedAction(frontDesk,'membership','dues',{id:'m1',amount:22})).status,200);
  const control=await scopedActor('Operaciones de Tenis','tennis-team','ops');
  const area=(await (await scopedRequest(control)).json()).world;
  assert.ok(area.entities.tenis);
  assert.equal(area.entities.cubierta.unit,'tennis-team');
  assert.equal(area.entities.racquet.unit,'tennis-team');
  for(const id of ['piscina','cam-tenis','m1'])assert.equal(area.entities[id],undefined);
  assert.equal((await scopedAction(control,'ops','task',{name:'Inspección de cancha',site:'tenis'})).status,200);
  assert.equal((await scopedAction(control,'ops','task',{name:'Fuera de ámbito',site:'piscina'})).status,403);
  const shiftRequest={name:'Turno en Tenis',staff:'coach-tenis',site:'cubierta',
    start:'2027-07-18T08:00:00-05:00',duration:240};
  const shifts=await Promise.all([scopedAction(personnel,'hr','scheduleShift',shiftRequest),
    scopedAction(personnel,'hr','scheduleShift',shiftRequest)]);
  assert.deepEqual(shifts.map(response=>response.status).sort(),[200,409]);
  const shiftId=(await shifts.find(response=>response.ok).json()).world.events[0].subject;
  const personnelHoyo=await scopedActor('Asistencia de Hoyo 19','restaurant-hoyo','hr');
  assert.equal((await scopedAction(personnelHoyo,'hr','shiftAttendance',{id:shiftId,direction:'entrada'})).status,403);
  assert.equal((await scopedAction(personnel,'hr','shiftAttendance',{id:shiftId,direction:'salida'})).status,409);
  const checkIns=await Promise.all([1,2].map(()=>scopedAction(personnel,'hr','shiftAttendance',{id:shiftId,direction:'entrada'})));
  assert.deepEqual(checkIns.map(response=>response.status).sort(),[200,409]);
  assert.equal((await scopedAction(personnel,'hr','shiftAttendance',{id:shiftId,direction:'salida'})).status,200);
  const rosterInput={name:'Alex Prado',position:'Auxiliar de cancha',unit:'tennis-team'};
  assert.equal((await scopedAction(personnelHoyo,'hr','hireStaff',rosterInput)).status,403);
  const registered=await scopedAction(personnel,'hr','hireStaff',rosterInput);
  assert.equal(registered.status,200);
  const registeredId=(await registered.json()).world.events[0].subject;
  assert.equal((await scopedAction(personnel,'hr','hireStaff',rosterInput)).status,409);
  assert.equal((await scopedAction(personnel,'hr','payroll',{id:registeredId,amount:65})).status,200);
  const tennisManager=await scopedActor('Gerencia de Tenis','tennis-team','manager');
  const tennisOperation=(await (await scopedRequest(tennisManager)).json()).world;
  assert.equal(tennisOperation.entities[registeredId].position,'Auxiliar de cancha');
  assert.equal(tennisOperation.entities[shiftId].state,'Completado');
  assert.ok(tennisOperation.entities[shiftId].checkInAt&&tennisOperation.entities[shiftId].checkOutAt);
  const recordedAttendance=tennisOperation.events.filter(event=>event.subject===shiftId&&event.action==='shiftAttendance');
  assert.equal(recordedAttendance.length,2);
  assert.ok(recordedAttendance.every(event=>event.actorName==='Asistencia de Tenis'));
  const hoyoOperation=(await (await scopedRequest(personnelHoyo)).json()).world;
  assert.equal(hoyoOperation.entities[registeredId],undefined);
  assert.equal(hoyoOperation.entities[shiftId],undefined);
  const diningManagement=(await (await scopedRequest(manager)).json()).world;
  assert.ok(!diningManagement.events.some(event=>event.subject===shiftId||event.subject===registeredId));
  const managerPage=await (await browser.newContext(devices['Pixel 7'])).newPage();
  await managerPage.goto(frontend);
  await managerPage.getByLabel('Código de la demostración').fill(tennisManager.key);
  await managerPage.getByRole('button',{name:'Entrar',exact:true}).click();
  const audit=managerPage.locator('[data-section="Auditoría operativa"]');
  await audit.getByLabel('Buscar operación').fill('Turno en Tenis');
  await audit.getByLabel('Perfil de la operación',{exact:true}).selectOption('hr');
  await audit.getByText('Asistencia de turno registrada',{exact:true}).first().waitFor();
  assert.equal(await audit.getByText('Asistencia de turno registrada',{exact:true}).count(),2);
  await audit.getByRole('button',{name:'Turno en Tenis',exact:true}).first().click();
  await managerPage.getByRole('dialog').getByText('Salida registrada',{exact:true}).waitFor();
  await managerPage.context().close();
  const supply=await perform('purchase','purchase',{supplier:'supplier1',stock:'fruit',qty:6,requiresApproval:true});
  const requisition=supply.events[0].subject;
  assert.equal((await action('purchase','receive',{id:requisition,qty:6})).status,409);
  await perform('finance','approvePurchase',{id:requisition});
  await perform('purchase','receive',{id:requisition,qty:6});
  const transferred=await perform('purchase','transferStock',{stock:'fruit',site:'snack',qty:4});
  const relocation=transferred.entities[transferred.events[0].subject];
  assert.equal(transferred.entities[relocation.targetStock].site,'snack');
  assert.equal(transferred.entities[relocation.targetStock].qty,4);
  assert.equal(transferred.entities.fruit.qty,2);
  const ridingCare=await scopedActor('Cuidado de Establos','riding-team','maintenance');
  const riding=(await (await scopedRequest(ridingCare)).json()).world;
  assert.ok(riding.entities.establos);
  assert.ok(riding.entities.horse1);
  assert.equal(riding.entities.asset2,undefined);
  assert.equal((await scopedAction(ridingCare,'maintenance','serviceAsset',{
    id:'horse1',procedure:'Registrar alimentación y agua',result:'Conforme',note:'Jornada de prueba'
  })).status,200);
  assert.equal((await scopedAction(ridingCare,'maintenance','serviceAsset',{
    id:'asset2',procedure:'Probar aspersor',result:'Conforme'
  })).status,403);
  const exercisePath='/api/demo?scenario=practice';
  const readExercise=async()=>(await (await request(exercisePath,{headers})).json()).world;
  const initialExercise=await readExercise();
  assert.equal(initialExercise.revision,0);
  assert.ok(initialExercise.generation);
  const practiceData={id:randomUUID(),role:'maintenance',action:'task',generation:initialExercise.generation,
    data:{name:'Práctica de restauración',site:'tenis'}};
  const practiceChange=()=>request('/api/demo/actions?scenario=practice',{method:'POST',headers,body:JSON.stringify(practiceData)});
  assert.equal((await practiceChange()).status,200);
  const changed=await readExercise();
  const restoreBody=JSON.stringify({generation:changed.generation,revision:changed.revision});
  assert.equal((await request('/api/demo/reset',{method:'POST',headers,body:restoreBody})).status,403);
  assert.equal((await request('/api/demo/reset?scenario=practice',{method:'POST',body:restoreBody})).status,401);
  const restored=await request('/api/demo/reset?scenario=practice',{method:'POST',headers,body:restoreBody});
  assert.equal(restored.status,200);
  const restoredWorld=(await restored.json()).world;
  assert.notEqual(restoredWorld.generation,initialExercise.generation);
  assert.equal(restoredWorld.revision,0);
  assert.equal((await practiceChange()).status,409);
  assert.equal((await (await request('/api/demo',{headers})).json()).world.entities[changed.events[0].subject],undefined);
  let pending = -1, exercisePending=-1;
  if(testRetry){
    assert.ok(failedBatch,'El Core de prueba rechazó el primer envío.');
    assert.ok((await (await request('/api/demo',{headers})).json()).corePending>0,'La cola conserva las operaciones pendientes.');
  }
  for (let i=0;i<(testRetry?140:60);i++) {
    pending=(await (await request('/api/demo',{headers})).json()).corePending;
    exercisePending=(await (await request(exercisePath,{headers})).json()).corePending;
    if (pending===0&&exercisePending===0) break;
    await delay(350);
  }
  assert.equal(pending,0,'Las operaciones deben salir de la cola al quedar confirmadas en Core.');
  assert.equal(exercisePending,0,'Core también debe confirmar las proyecciones aisladas de la práctica.');
  const graphPath='/api/demo/core/graph/'+orderId;
  assert.equal((await request(graphPath,{headers:guestHeaders})).status,403);
  assert.equal((await request(graphPath+'?scenario=practice',{headers})).status,404);
  const graph=await request(graphPath,{headers});
  assert.equal(graph.status,200);
  const proof=await graph.json();
  assert.ok(Number.isFinite(Date.parse(proof.confirmedAt)));
  assert.ok(proof.relationships.some(edge=>edge.type==='for_table'&&edge.name===root.world.entities.mesa.name&&edge.location==='Vigente'));
  const reservationGraph=await request('/api/demo/core/graph/'+familyReservationId,{headers});
  assert.equal(reservationGraph.status,200);
  const reservationProof=await reservationGraph.json();
  assert.equal(reservationProof.locationPending,false);
  assert.deepEqual(reservationProof.relationships.filter(edge=>edge.type==='located_in').map(edge=>[edge.name,edge.location]).sort(),
    [['Tenis cubierto','Vigente'],['Tenis exterior','Anterior']]);
  const repairGraph=await request('/api/demo/core/graph/'+repairId,{headers});
  assert.equal(repairGraph.status,200);
  assert.ok((await repairGraph.json()).relationships.some(edge=>edge.type==='for_task'&&edge.name===task.name));
  if(testRetry){
    assert.equal(attempts.get(failedBatch),2,'Se reintentó el mismo lote.');
    assert.equal(delivered.filter(batch=>batch.request_id===failedBatch).length,1,'El lote solo se confirmó una vez.');
  }
  assert.ok(delivered.some(b=>b.entities.some(e=>e.type==='Order'&&e.state.state==='Listo')));
  assert.ok(delivered.some(b=>b.relations.some(e=>e.type==='located_in'&&e.target.key==='tenis')));
  assert.ok(delivered.some(batch=>batch.provenance.action==='schedule'&&batch.provenance.participant===trainer.participant.id));
  assert.ok(delivered.some(batch=>batch.provenance.action==='hireStaff'&&batch.relations.some(edge=>
    edge.source.key===registeredId&&edge.type==='operated_by'&&edge.target.key==='tennis-team')));
  assert.ok(delivered.some(batch=>batch.provenance.action==='shiftAttendance'&&batch.entities.some(entity=>
    entity.key===shiftId&&entity.state.state==='Completado'&&entity.state.checkInAt&&entity.state.checkOutAt)));
  assert.ok(delivered.some(batch=>batch.provenance.action==='journal'&&batch.relations.some(edge=>
    edge.type==='for_task'&&edge.source.key===repairId&&edge.target.key===task.id)));
  assert.ok(delivered.some(batch=>batch.source==='ctgc-demo-access'&&batch.provenance.event==='revoked'&&
    batch.entities.some(entity=>entity.type==='AccessGrant'&&entity.key===secondScope&&entity.state.status==='Revocado')));
  assert.ok(delivered.some(batch=>batch.source==='ctgc-demo-access'&&batch.relations.some(edge=>edge.type==='delegated_by')));

  assert.ok(delivered.some(batch=>batch.evidence_kind==='observation'&&batch.provenance.source==='cam-tenis'&&
    batch.provenance.confidence===0.91&&batch.provenance.simulated&&batch.entities.some(entity=>entity.key===observationId)));
  const isolated=delivered.find(batch=>batch.provenance.practice_generation===initialExercise.generation);
  assert.ok(isolated.entities.every(entity=>entity.namespace.startsWith('ctgc:practice:')));
  assert.ok(isolated.relations.every(relation=>relation.target.namespace.startsWith('ctgc:practice:')));
  console.log('Delegación, revocación, observación espacial, inspección y cierre del matrimonio verificados.');

  if(!process.env.CTGC_TEST_CORE_HTTP){
    const pair='/api/demo/core/pair';
    const issuedAt=Date.now();
    const signed=(timestamp,origin=pairedOrigin)=>{
      const nonce=pairNonce;
      const signature=createHmac('sha256',pairKey).update(origin+'\n'+timestamp+'\n'+nonce).digest('hex');
      return {method:'POST',headers:{Authorization:'CTGC-Pair '+signature,'Content-Type':'application/json'},
        body:JSON.stringify({origin,issuedAt:timestamp,nonce})};
    };
    assert.equal((await request(pair,{method:'POST',body:'{}'})).status,401);
    assert.equal((await request(pair,signed(issuedAt-180000))).status,401);
    assert.equal((await request(pair,signed(issuedAt,'https://example.org'))).status,401);
    assert.equal(linkedRequests,0);
    assert.equal((await request(pair,signed(issuedAt))).status,200);
    assert.equal((await request(pair,signed(issuedAt-1))).status,409);
    assert.deepEqual(await (await request('/api/demo/core',{headers})).json(),{space:'ctgc',connected:true});
    const pairedTask=await action('maintenance','task',{name:'Probar vínculo renovado',site:'tenis'});
    assert.equal(pairedTask.status,200);
    const pairedId=(await pairedTask.json()).world.events[0].subject;
    let pairedPending=true;
    for(let attempt=0;attempt<50&&pairedPending;attempt++){
      pairedPending=(await (await request('/api/demo',{headers})).json()).corePending>0;
      if(pairedPending)await delay(200);
    }
    assert.equal(pairedPending,false);
    assert.ok(delivered.some(batch=>batch.entities.some(entity=>entity.key===pairedId)));
    assert.ok(linkedRequests>=3);
    console.log('Vinculación firmada, caducidad, rechazo de otros orígenes y proyección con credencial de sesión verificados.');
  }

} finally {
  await browser?.close();
  preview?.kill();
  await worker.dispose();
  await rm(folder,{recursive:true,force:true});
}
