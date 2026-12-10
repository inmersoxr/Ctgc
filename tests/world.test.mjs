import test from 'node:test';
import assert from 'node:assert/strict';
import {apply,blocked,dishAvailable,list,seed,stockAvailable} from '../src/world.mjs';

const now='2026-12-10T14:00:00Z';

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
