import test from 'node:test';
import assert from 'node:assert/strict';
import {financialResults} from '../src/financial-report.mjs';
import {apply,blocked,dishAvailable,eventOutcome,list,operationalSchedule,reservationAlternatives,seed,stockAt,stockAvailable} from '../src/world.mjs';

const now='2026-12-10T14:00:00Z';

test('an alternative only moves the same reservation if the slot remains free',()=>{
  const input={site:'tenis',start:'2026-12-11T10:00:00-05:00',duration:60,participant:'m2'};
  let w=apply(seed(),'member','reserve',input,'court',now);
  w=apply(w,'maintenance','task',{site:'tenis',name:'Revisión de superficie',blocking:true},'closure',now);
  const id='reservation-court';
  const first=reservationAlternatives(w,w.entities[id],Date.parse(now))[0];
  assert.equal(first.site,'cubierta');
  const proposed={id,affectedSite:'tenis',...first};
  w=apply(w,'sports','reserve',first,'competing-court',now);
  assert.throws(()=>apply(w,'member','reschedule',proposed,'lost-slot',now),/incompatible/);
  const available=reservationAlternatives(w,w.entities[id],Date.parse(now))[0];
  assert.equal(available.start,first.start+3600000);
  w=apply(w,'member','reschedule',{...proposed,...available},'move-court',now);
  assert.equal(w.entities[id].site,'cubierta');
  assert.equal(w.entities[id].member,'m2');
  assert.throws(()=>apply(w,'member','reschedule',proposed,'stale-option',now),/reserva afectada cambió/);
});

test('a reservation conflicts, becomes affected, and can be canceled after reopening',()=>{
  const input={site:'tenis',start:'2026-12-11T10:00:00-05:00',duration:60};
  let w=apply(seed(),'member','reserve',input,'r1',now);
  assert.throws(()=>apply(w,'sports','reserve',input,'r2',now),/incompatible/);
  w=apply(w,'maintenance','task',{site:'tenis',name:'Reparar',blocking:true},'t1',now);
  assert.equal(w.entities['reservation-r1'].state,'Afectada');
  assert.throws(()=>apply(w,'member','reserve',input,'r3',now),/bloqueada/);
  assert.throws(()=>apply(w,'cleaning','advance',{id:'task-t1'},'bad',now),/departamento/);
  for(const key of ['t2','t3','t4']) w=apply(w,'maintenance','advance',{id:'task-t1'},key,now);
  assert.equal(blocked(w,'tenis'),false);
  assert.equal(w.entities['reservation-r1'].state,'Confirmada');
  w=apply(w,'member','cancel',{id:'reservation-r1'},'cancel',now);
  assert.doesNotThrow(()=>apply(w,'member','reserve',input,'r4',now));
});

test('restaurant routing, inventory and member settlement are consistent and idempotent',()=>{
  let w=seed();
  const request={table:'mesa',lines:[{id:'steak',qty:2,note:'Sin sal'}]};
  assert.throws(()=>apply(w,'member','order',{...request,table:'mesa2'},'wrong',now),/establecimiento/);
  w=apply(w,'member','order',request,'pedido',now);
  assert.equal(w,apply(w,'member','order',request,'pedido',now));
  assert.equal(stockAvailable(w,'beef'),10);
  const id='order-pedido',line='0';
  assert.throws(()=>apply(w,'member','prepare',{id,line},'invalid',now),/autorizada/);
  w=apply(w,'kitchen','prepare',{id,line},'cook',now);
  assert.equal(w.entities.beef.qty,10);
  assert.equal(stockAvailable(w,'beef'),10);
  w=apply(w,'kitchen','ready',{id,line},'ready',now);
  w=apply(w,'waiter','deliver',{id},'delivery',now);
  w=apply(w,'pos','pay',{id,method:'Membresía',parts:2,discount:10},'pay',now);
  assert.equal(w.entities.m1.balance,3402);
  assert.deepEqual(w.entities['receipt-pay'].parts,[1701,1701]);
  assert.equal(list(w,'entry').filter(e=>e.source===id).length,1);
  assert.throws(()=>apply(w,'pos','pay',{id,method:'Membresía'},'duplicate',now),/pendiente/);
});

test('replenishment and partial receipt restore menu availability once',()=>{
  let w=seed();
  assert.equal(dishAvailable(w,w.entities.fruits),false);
  w=apply(w,'purchase','purchase',{stock:'fruit',qty:3},'p',now);
  w=apply(w,'purchase','receive',{id:'purchase-p',qty:2},'partial',now);
  assert.equal(dishAvailable(w,w.entities.fruits),true);
  assert.equal(w,apply(w,'purchase','receive',{id:'purchase-p',qty:2},'partial',now));
  assert.throws(()=>apply(w,'purchase','receive',{id:'purchase-p',qty:2},'more',now),/supera/);
  w=apply(w,'purchase','receive',{id:'purchase-p',qty:1},'final',now);
  assert.equal(w.entities.fruit.qty,3);
});

test('invitations, events and spatial observations produce traceable records',()=>{
  let w=apply(seed(),'member','invite',{name:'Andrea'},'visit',now);
  w=apply(w,'security','access',{id:'invite-visit'},'in',now);
  w=apply(w,'security','access',{id:'invite-visit'},'out',now);
  assert.deepEqual(list(w,'access').map(e=>e.state),['Dentro','Salió']);
  w=apply(w,'events','event',{name:'Conferencia',site:'salon',start:'2026-12-11T10:00:00-05:00',duration:180,guests:25,budget:400},'event',now);
  assert.equal(list(w,'task').filter(e=>e.event==='event-event').length,6);
  w=apply(w,'security','observe',{camera:'cam-tenis',kind:'Congestión',value:12},'obs',now);
  w=apply(w,'security','confirm',{id:'observation-obs'},'incident',now);
  for(const key of ['work','inspect','complete'])w=apply(w,'security','advance',{id:'task-incident'},key,now);
  assert.equal(w.entities['observation-obs'].state,'Resuelta');
  assert.equal(w.entities['task-incident'].site,'tenis');
});

test('social reservations block event bookings, and linked catering, staffing and payment gate closure',()=>{
  const input={name:'Reunión CTGC',site:'salon',start:'2026-12-11T10:00:00-05:00',duration:120,guests:8,budget:250,dish:'fruits',servings:8};
  let w=apply(seed(),'member','reserve',input,'social',now);
  assert.throws(()=>apply(w,'events','event',input,'conflict',now),/incompatible/);
  assert.throws(()=>apply(w,'sports','cancel',{id:'reservation-social'},'bad',now),/área/);
  w=apply(w,'member','cancel',{id:'reservation-social'},'cancel',now);
  w=apply(w,'events','event',input,'socialevent',now);
  const id='event-socialevent';
  const purchase=list(w,'purchase').find(p=>p.event===id);
  assert.equal(purchase.qty,8);
  assert.throws(()=>apply(w,'food','catering',{id},'tooearly',now),/recepciones/);
  w=apply(w,'purchase','receive',{id:purchase.id,qty:8},'receive',now);
  w=apply(w,'food','catering',{id},'catering',now);
  const orderid='order-catering';
  w=apply(w,'kitchen','prepare',{id:orderid,line:'0'},'prepare',now);
  w=apply(w,'kitchen','ready',{id:orderid,line:'0'},'ready',now);
  w=apply(w,'waiter','deliver',{id:orderid},'deliver',now);
  assert.equal(w.entities.fruit.qty,0);
  w=apply(w,'finance','journal',{name:'Montaje de prueba',amount:25,event:id},'venue-expense',now);
  assert.deepEqual(eventOutcome(w,id),{reserved:25000,committed:0,received:0,inventory:960,direct:2500,cost:3460});
  assert.throws(()=>apply(w,'events','eventClose',{id},'closeearly',now),/tareas/);
  const tasks=list(w,'task').filter(t=>t.event===id);
  w=apply(w,'hr','assign',{id:tasks.find(t=>t.department==='Recursos humanos').id,staff:'e2'},'assignment',now);
  w=apply(w,'finance','settle',{id:list(w,'entry').find(e=>e.event===id).id},'payment',now);
  const actors=['events','food','hr','purchase','cleaning','finance'];
  tasks.forEach((task,index)=>{
    for(const step of ['start','inspect','close'])w=apply(w,actors[index],'advance',{id:task.id},actors[index]+step,now);
  });
  assert.equal(blocked(w,'salon'),false);
  w=apply(w,'events','eventClose',{id},'close',now);
  assert.equal(w.entities[id].state,'Cerrado');
});

test('access codes, member dues and settlement update the same subject',()=>{
  let w=apply(seed(),'member','invite',{name:'Visita guiada'},'GUIDED77',now);
  const access={code:'guided77'};
  w=apply(w,'security','access',access,'enter',now);
  w=apply(w,'security','access',access,'exit',now);
  assert.deepEqual(list(w,'access').map(e=>e.state),['Dentro','Salió']);
  w=apply(w,'security','access',{code:'CTGC-M1'},'member-entry',now);
  assert.equal(w.entities['access-member-entry'].member,'m1');
  w=apply(w,'membership','dues',{id:'m1',amount:20},'dues',now);
  w=apply(w,'finance','settle',{id:'entry-dues'},'settle',now);
  assert.equal(w.entities.m1.balance,0);
  assert.throws(()=>apply(w,'finance','settle',{id:'entry-dues'},'dup',now),/liquidada/);
});

test('table menu analytics, pause, self-service payment and one review per order',()=>{
  let w=apply(seed(),'member','previewDish',{id:'steak'},'views',now);
  assert.equal(w.entities.steak.views,1);
  w=apply(w,'food','pauseDish',{id:'steak'},'pause',now);
  const data={table:'mesa',lines:[{id:'steak',qty:1}]};
  assert.throws(()=>apply(w,'member','order',data,'paused',now),/pausado/);
  w=apply(w,'food','pauseDish',{id:'steak'},'resume',now);
  w=apply(w,'member','order',data,'order',now);
  const id='order-order';
  w=apply(w,'kitchen','prepare',{id,line:'0'},'prepare',now);
  w=apply(w,'kitchen','ready',{id,line:'0'},'ready',now);
  w=apply(w,'waiter','deliver',{id},'deliver',now);
  assert.throws(()=>apply(w,'member','tablePay',{id,method:'Mercado Pago simulado'},'bad',now),/Solicita/);
  w=apply(w,'member','requestBill',{id,method:'Mercado Pago simulado'},'bill',now);
  w=apply(w,'member','tablePay',{id,method:'Mercado Pago simulado'},'payment',now);
  assert.equal(w.entities[id].state,'Liquidado');
  assert.equal(w.entities['service-bill'].state,'Atendida');
  w=apply(w,'member','review',{id,rating:5,comment:'Excelente'},'review',now);
  assert.throws(()=>apply(w,'member','review',{id,rating:5},'duplicate',now),/una reseña/);
});

test('a class holds the venue, prevents instructor conflicts and shares enrollment with the member',()=>{
  const start='2026-12-11T11:00:00-05:00';
  const input={name:'Clase de saque',kind:'Clase',site:'tenis',staff:'e1',start,duration:60,guests:4};
  let w=apply(seed(),'sports','schedule',input,'lesson',now);
  assert.throws(()=>apply(w,'sports','schedule',{...input,site:'racquet'},'other',now),/instructor/);
  assert.throws(()=>apply(w,'member','reserve',input,'venue',now),/incompatible/);
  w=apply(w,'member','enroll',{id:'session-lesson'},'enroll',now);
  assert.equal(w.entities['enrollment-enroll'].session,'session-lesson');
  assert.throws(()=>apply(w,'member','enroll',{id:'session-lesson'},'again',now),/inscrita/);
});

test('family agenda, independent golf responses, and one table per time window',()=>{
  const act=(w,action,data,key,memberId='m1')=>apply(w,'member',action,data,key,now,{memberId});
  const day='2026-12-11T';
  let w=act(seed(),'reserve',{site:'tenis',participant:'m2',start:day+'10:00:00-05:00',duration:60},'tennis');
  assert.equal(w.entities['reservation-tennis'].member,'m2');
  assert.throws(()=>act(w,'reserve',{site:'racquet',participant:'m2',start:day+'10:00:00-05:00',duration:60},'overlap'),/otra actividad/);
  assert.throws(()=>act(w,'cancel',{id:'reservation-tennis'},'cancel','m-juan'),/ámbito/);
  w=act(w,'tee',{start:day+'11:00:00-05:00',invited:['m-juan','m-pedro']},'golf');
  const calls=list(w,'teeInvite');
  assert.throws(()=>act(w,'teeReply',{id:calls[0].id,state:'Aceptada'},'bad','m-pedro'),/no disponible/);
  w=act(w,'teeReply',{id:calls[0].id,state:'Aceptada'},'yes','m-juan');
  w=act(w,'teeReply',{id:calls[1].id,state:'Rechazada'},'no','m-pedro');
  assert.equal(w.entities['tee-golf'].guests,2);
  const lunch={site:'hoyo',start:day+'13:00:00-05:00',duration:90,guests:3};
  w=act(w,'dining',lunch,'lunch');
  assert.equal(w.entities['dining-lunch'].table,'mesa');
  assert.throws(()=>act(w,'dining',lunch,'collision','m-juan'),/No hay mesa/);
  w=act(w,'order',{table:'mesa',dining:'dining-lunch',lines:[{id:'steak',qty:1}]},'preorder');
  assert.equal(w.entities['order-preorder'].state,'Programado');
  assert.throws(()=>apply(w,'kitchen','releaseOrder',{id:'order-preorder'},'early',now),/45 minutos/);
  w=act(w,'cancelAgenda',{id:'dining-lunch'},'release');
  assert.equal(w.entities['order-preorder'].state,'Cancelado');
  assert.equal(stockAvailable(w,'beef'),12);
});

test('table identity cannot inherit a member account or operate on another table or session',()=>{
  const qr={tableId:'mesa',tableSession:'qr1'};
  const request={table:'mesa',member:'m1',lines:[{id:'steak',qty:1}]};
  let w=apply(seed(),'member','order',request,'qr',now,qr);
  assert.equal(w.entities['order-qr'].member,undefined);
  assert.equal(w.entities['order-qr'].tableSession,'qr1');
  assert.throws(()=>apply(w,'member','order',{...request,table:'mesa2'},'other',now,qr),/fuera de la sesión/);
  const id='order-qr',line='0';
  w=apply(w,'kitchen','prepare',{id,line},'prep',now);
  w=apply(w,'kitchen','ready',{id,line},'ready',now);
  w=apply(w,'waiter','deliver',{id},'deliver',now);
  assert.throws(()=>apply(w,'member','requestBill',{id,method:'Efectivo'},'bad',now,{...qr,tableSession:'qr2'}),/cuenta/);
  assert.throws(()=>apply(w,'pos','pay',{id,method:'Membresía'},'bad-charge',now),/membresía/);
  w=apply(w,'member','requestBill',{id,method:'Efectivo'},'bill',now,qr);
  assert.equal(w.entities[id].paymentRequest,'Efectivo');
});

test('organization is recursive and preserves operational site IDs',()=>{
  let w=apply(seed(),'manager','newUnit',{parent:'ctgc',name:'Servicios a socios'},'dept',now);
  w=apply(w,'manager','newUnit',{parent:'organization-dept',name:'Comedor social'},'restaurant',now);
  assert.equal(w.entities['organization-restaurant'].parent,'organization-dept');
  assert.equal(w.entities.hoyo.unit,'restaurant-hoyo');
  assert.equal(w.entities['restaurant-hoyo'].parent,'gastronomy');
  assert.throws(()=>apply(w,'waiter','newUnit',{parent:'ctgc',name:'Otra'},'no',now),/autorizada/);
});

test('a spatial observation can route work to maintenance and notify an affected member',()=>{
  let w=apply(seed(),'member','reserve',{site:'tenis',start:'2026-12-11T12:00:00-05:00',duration:60},'book',now);
  w=apply(w,'security','observe',{camera:'cam-tenis',kind:'Incidencia',value:1},'reading',now);
  w=apply(w,'security','confirm',{id:'observation-reading',department:'Mantenimiento',blocking:true},'assign',now);
  assert.equal(w.entities['reservation-book'].state,'Afectada');
  assert.equal(list(w,'notice').at(-1).member,'m1');
  for(const step of ['work','inspect','finish'])w=apply(w,'maintenance','advance',{id:'task-assign'},step,now);
  assert.equal(w.entities['reservation-book'].state,'Confirmada');
  assert.equal(w.entities['observation-reading'].state,'Resuelta');
  assert.match(list(w,'notice').at(-1).name,/restablecida/);
});

test('a member can accept their own wedding quote once, producing shared operational records',()=>{
  const request={name:'Matrimonio Ortega',site:'salon',start:'2026-12-11T19:00:00-05:00',duration:240,guests:120};
  let w=apply(seed(),'member','weddingRequest',request,'request',now);
  const id='eventRequest-request';
  w=apply(w,'events','quoteWedding',{id,budget:1500,catering:'Cena',contract:'CTGC-151'},'quote',now);
  assert.throws(()=>apply(w,'member','acceptWedding',{id},'other',now,{memberId:'m-juan'}),/Cotización no disponible/);
  w=apply(w,'member','acceptWedding',{id},'confirm',now);
  const event=w.entities['event-confirm'];
  assert.equal(w.entities[id].event,event.id);
  assert.equal(list(w,'reservation').find(e=>e.event===event.id).site,'salon');
  assert.equal(list(w,'task').filter(e=>e.event===event.id).length,6);
  assert.equal(list(w,'entry').filter(e=>e.event===event.id).length,2);
  assert.throws(()=>apply(w,'member','acceptWedding',{id},'repeat',now),/Cotización no disponible/);
});

test('a split bill posts each payment method once and only charges the membership portion',()=>{
  let w=apply(seed(),'member','order',{table:'mesa',lines:[{id:'steak',qty:1}]},'split',now);
  const id='order-split',line='0';
  w=apply(w,'kitchen','prepare',{id,line},'split-prepare',now);
  w=apply(w,'kitchen','ready',{id,line},'split-ready',now);
  w=apply(w,'waiter','deliver',{id},'split-deliver',now);
  const data={id,parts:2,firstAmount:1000,method:'Efectivo',secondMethod:'Membresía'};
  assert.throws(()=>apply(w,'pos','pay',{...data,firstAmount:1890},'invalid-split',now),/primera parte/);
  w=apply(w,'pos','pay',data,'split-pay',now);
  assert.equal(w,apply(w,'pos','pay',data,'split-pay',now));
  assert.throws(()=>apply(w,'pos','pay',data,'duplicate-split',now),/pendiente/);
  assert.equal(w.entities.m1.balance,890);
  assert.deepEqual(w.entities['receipt-split-pay'].payments,[{amount:1000,method:'Efectivo'},{amount:890,method:'Membresía'}]);
  assert.deepEqual(list(w,'entry').filter(entry=>entry.source===id).map(entry=>[entry.amount,entry.account]),[[1000,'Ingresos'],[890,'Por cobrar']]);
});


test('the institutional planner reconciles reservations and staffing without double-shifts',()=>{
  const start='2027-07-17T10:00:00-05:00';
  let w=apply(seed(),'hr','scheduleShift',{name:'Apertura',site:'tenis',staff:'coach-tenis',start,duration:120},'shift-test',now);
  assert.throws(()=>apply(w,'hr','scheduleShift',{name:'Otro turno',site:'piscina',staff:'coach-tenis',start,duration:30},'overlap',now),/turno/);
  w=apply(w,'sports','schedule',{name:'Clase de mañana',site:'tenis',staff:'coach-tenis',start,duration:60,guests:4},'planned-class',now);
  const instant=Date.parse(start);
  assert.deepEqual(operationalSchedule(w,instant,instant+3*3600000).map(item=>item.type),['shift','session']);
});


test('approved supplies move to one venue and retain a traceable allocation',()=>{
  let w=apply(seed(),'purchase','purchase',{stock:'fruit',qty:5,requiresApproval:true},'request-fruit',now);
  const id='purchase-request-fruit';
  assert.throws(()=>apply(w,'purchase','receive',{id,qty:5},'blocked-receipt',now),/aprobarse/);
  w=apply(w,'finance','approvePurchase',{id},'approval-fruit',now);
  w=apply(w,'purchase','receive',{id,qty:5},'receive-fruit',now);
  w=apply(w,'purchase','transferStock',{stock:'fruit',site:'snack',qty:3},'transfer-fruit',now);
  const shelf=stockAt(w,'fruit','snack');
  assert.equal(shelf.qty,3);
  assert.equal(stockAt(w,'fruit','hoyo').qty,2);
  const moves=list(w,'movement').filter(move=>move.source==='transfer-transfer-fruit');
  assert.equal(moves.reduce((sum,move)=>sum+move.qty,0),0);
  w=apply(w,'member','order',{table:'mesa2',lines:[{id:'fruits',qty:3}]},'snack-fruit-order',now);
  assert.equal(stockAvailable(w,shelf.id),0);
  assert.equal(stockAvailable(w,'fruit'),2);
  assert.throws(()=>apply(w,'purchase','transferStock',{stock:shelf.id,site:'hoyo',qty:1},'duplicate-allocation',now),/libres/);
});


test('asset care keeps procedure evidence and reopens the venue after inspection',()=>{
  let w=seed();
  const field={id:'asset2',procedure:'Probar aspersor',result:'Requiere revisión',note:'Presión irregular',blocking:true};
  assert.throws(()=>apply(w,'maintenance','serviceAsset',{...field,procedure:'Revisar casco'},'wrong-care',now),/procedimiento/);
  w=apply(w,'maintenance','serviceAsset',field,'irrigation-care',now);
  assert.equal(w.entities['assetLog-irrigation-care'].note,'Presión irregular');
  assert.equal(w.entities.asset2.state,'En revisión');
  assert.equal(blocked(w,'golf'),true);
  for(const stage of ['start','inspect','close'])w=apply(w,'maintenance','advance',{id:'task-irrigation-care'},stage,now);
  assert.equal(w.entities.asset2.state,'Operativo');
  assert.equal(blocked(w,'golf'),false);
});

test('catering purchases only the shortage at the same stock location used by the kitchen',()=>{
  let w=apply(seed(),'purchase','purchase',{stock:'fruit',qty:8},'base-stock',now);
  w=apply(w,'purchase','receive',{id:'purchase-base-stock',qty:8},'receive-base',now);
  w=apply(w,'purchase','transferStock',{stock:'fruit',site:'snack',qty:3},'stock-snack',now);
  const local=stockAt(w,'fruit','snack');
  const input={name:'Reunión CTGC',site:'salon',start:'2026-12-11T10:00:00-05:00',duration:120,
    guests:8,budget:250,dish:'fruits',servings:4};
  w=apply(w,'events','event',input,'local-catering',now);
  const purchase=list(w,'purchase').find(item=>item.event==='event-local-catering');
  assert.equal(purchase.stock,local.id);
  assert.equal(purchase.site,'snack');
  assert.equal(purchase.qty,1);
  w=apply(w,'purchase','receive',{id:purchase.id,qty:1},'receive-local-catering',now);
  w=apply(w,'food','catering',{id:'event-local-catering'},'local-catering-order',now);
  w=apply(w,'kitchen','prepare',{id:'order-local-catering-order',line:'0'},'prepare-local-catering',now);
  assert.equal(w.entities[local.id].qty,0);
  assert.equal(w.entities.fruit.qty,5);
});


test('unit results count consumption and sale once after settling receivables',()=>{
  let w=apply(seed(),'member','order',{table:'mesa',lines:[{id:'steak',qty:1}]},'unit-order',now);
  const id='order-unit-order',line='0';
  w=apply(w,'kitchen','prepare',{id,line},'unit-prepare',now);
  w=apply(w,'kitchen','ready',{id,line},'unit-ready',now);
  w=apply(w,'waiter','deliver',{id},'unit-deliver',now);
  w=apply(w,'pos','pay',{id,method:'Membresía'},'unit-pay',now);
  const find=world=>financialResults(world.entities).find(result=>result.unit==='restaurant-hoyo');
  assert.equal(find(w).revenue,1890);
  assert.equal(find(w).receivable,1890);
  assert.equal(find(w).materials,610);
  w=apply(w,'finance','settle',{id:'entry-unit-pay'},'unit-settle',now);
  assert.equal(find(w).revenue,1890);
  assert.equal(find(w).receivable,0);
  assert.equal(find(w).balance,1280);
});
