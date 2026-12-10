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
