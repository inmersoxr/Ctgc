import {addOrganizationSeed,entityWithinOrganization} from './organization.mjs';
import {addRestaurantCatalog} from './restaurant-catalog.mjs';
import {assetProcedures} from './asset-procedures.mjs';
import sites from './sites.json' with { type: 'json' };

export const roles = {
  ops:'Centro de operaciones', member:'Socio', manager:'Gerencia', membership:'Membresías',
  finance:'Contabilidad', hr:'Recursos humanos', food:'Administración gastronómica',
  waiter:'Meseros', kitchen:'Chef / KDS', pos:'Caja / POS', purchase:'Compras y bodegas',
  sports:'Deportes', events:'Eventos', cleaning:'Limpieza', maintenance:'Mantenimiento', security:'Seguridad'
};

const referenceUnitCosts={beef:550,potato:60,fruit:120};
export const money = cents => new Intl.NumberFormat('es-EC', {style:'currency',currency:'USD'}).format(cents/100);
const item = (id,type,name,props={}) => ({id,type,name,...props});
export const scenarioParticipants = [
  item('family-ortega','family','Familia Ortega',{member:'m1'}),
  item('m2','member','Camila Ortega',{family:'Familia Ortega',familyId:'family-ortega',state:'Activa',balance:0}),
  item('m-juan','member','Juan Salazar',{state:'Activa',balance:0}),
  item('m-pedro','member','Pedro Vélez',{state:'Activa',balance:0})
];

export function participantsFor(w,memberId){
  const person=w.entities[memberId];
  const family=w.entities[person?.familyId];
  return list(w,'member').filter(other=>other.id===memberId||
    (family&&family.member===memberId&&other.familyId===family.id));
}

export function acceptedGolfGuests(world,teeId){
  return list(world,'teeInvite').filter(invite=>invite.tee===teeId&&invite.state==='Aceptada'&&
    world.entities[invite.member]?.state==='Activa').map(invite=>invite.member);
}

export function seed() {
  const initial = [
    ...scenarioParticipants,
    ...sites.map(([id,name,category])=>item(id,'site',name,{category,capacity:id==='salon'?120:id==='parking'?80:category==='Golf'?36:category==='Bienestar'?24:12,provenance:'Referencial'})),
    item('m1','member','Isabel Ortega',{family:'Familia Ortega',familyId:'family-ortega',state:'Activa',balance:0}),
    item('e1','staff','Lucía Mora',{department:'Operaciones',shift:'08:00 – 16:00',state:'Programado'}),
    item('e2','staff','Mateo Arias',{department:'Gastronomía',shift:'10:00 – 18:00',state:'Programado'}),
    item('beef','stock','Lomo de res',{qty:12,unit:'porciones',site:'hoyo'}),item('potato','stock','Papas andinas',{qty:22,unit:'porciones',site:'hoyo'}),
    item('fruit','stock','Fruta fresca',{qty:0,unit:'porciones'}),
    item('steak','dish','Lomo del Hoyo 19',{site:'hoyo',station:'Parrilla',price:1890,recipe:{beef:1,potato:1}}),
    item('fruits','dish','Ensalada de frutas',{site:'snack',station:'Fríos',price:650,recipe:{fruit:1}}),
    item('fruits2','dish','Ensalada de frutas',{site:'hoyo',station:'Fríos',price:650,recipe:{fruit:1}}),
    item('mesa','table','Mesa 04',{site:'hoyo',state:'Libre',capacity:4}),item('mesa2','table','Mesa 02',{site:'snack',state:'Libre',capacity:4}),
    item('asset1','asset','Bomba de recirculación',{site:'piscina',state:'Operativo',category:'Hidráulica'}),
    item('asset2','asset','Aspersor sector norte',{site:'golf',state:'Operativo',category:'Riego'}),
    item('horse1','asset','Alazán',{site:'establos',state:'Operativo',category:'Hípica'}),
    item('asset3','asset','Tablero eléctrico',{site:'tecnica',state:'Operativo',category:'Electricidad'}),
    item('asset4','asset','Climatización salón',{site:'salon',state:'Operativo',category:'Climatización'}),
    item('asset5','asset','Carro de jardinería',{site:'golf',state:'Operativo',category:'Jardinería'}),
    item('asset6','asset','Red de entrenamiento',{site:'tenis',state:'Operativo',category:'Equipamiento deportivo'}),
    item('supplier1','supplier','Distribuidora del Austro',{state:'Activo'}),
    item('agreement','agreement','Club corresponsal · Demo',{state:'Vigente'}),
    item('budget1','budget','Operación mensual',{amount:2400000,state:'Aprobado'}),
    item('doc1','document','Protocolo de reapertura',{state:'Vigente'}),
    item('academy1','academy','Academia de tenis',{site:'tenis',instructor:'Lucía Mora',state:'Abierta'}),
    ...[['cam-tenis','Tenis','tenis'],['cam-acceso','Acceso principal','entrada'],['cam-hoyo','Terraza Hoyo 19','hoyo']].map(([id,name,site])=>item(id,'camera',name,{site,state:'En línea',coverage:'Área común · referencial',direction:'Noreste',stream:id})),
    item('sensor1','sensor','Temperatura del agua',{site:'piscina',state:'Operativo',value:28}),
    item('ledger0','entry','Cuotas de membresía · apertura',{amount:184000,method:'Simulado',account:'Ingresos',closed:'apertura'}),
    item('ledger1','entry','Abastecimiento operativo',{amount:-27500,method:'Simulado',account:'Egresos',closed:'apertura'}),
    item('r0','reservation','Práctica de academia',{site:'racquet',start:Date.parse('2026-12-12T14:00:00-05:00'),end:Date.parse('2026-12-12T15:00:00-05:00'),state:'Confirmada'}),
    item('task1','task','Inspección de superficie',{site:'tenis',state:'Pendiente',department:'Mantenimiento',blocking:false}),
    item('task2','task','Preparar salón',{site:'salon',state:'Pendiente',department:'Limpieza',blocking:false})
  ];
  const entities=Object.fromEntries(initial.map(e=>[e.id,e]));
  addOrganizationSeed(entities);
  addRestaurantCatalog(entities);
  return {revision:0,entities,events:[
    {id:'seed-turn',subject:'e1',name:'Turno de Operaciones programado',action:'staff',role:'hr',at:'2026-12-10T14:00:00Z',revision:0},
    {id:'seed-court',subject:'r0',name:'Práctica de academia · Racquet',action:'reserve',role:'sports',at:'2026-12-10T13:30:00Z',revision:0}
  ],operations:{}};
}
export const list = (w,type) => Object.values(w.entities).filter(e=>e.type===type);
export function taskExpenses(world) {
  const totals=new Map();
  for(const entry of list(world,'entry')){
    if(entry.task&&entry.account==='Egresos')totals.set(entry.task,(totals.get(entry.task)??0)-entry.amount);
  }
  return totals;
}
export function eventOutcome(world,eventId) {
  const event=world.entities[eventId];
  const entries=list(world,'entry').filter(entry=>entry.event===eventId);
  const contracts=entries.filter(entry=>entry.method==='Contrato simulado'&&entry.account==='Por cobrar');
  const received=contracts.filter(entry=>entry.settled&&world.entities[entry.settled]).reduce((sum,entry)=>sum+entry.amount,0);
  const committed=contracts.reduce((sum,entry)=>sum+entry.amount,0);
  const inventory=list(world,'movement').filter(entry=>entry.event===eventId).reduce((sum,entry)=>sum+(entry.cost??0),0);
  const direct=entries.filter(entry=>entry.account==='Egresos').reduce((sum,entry)=>sum-entry.amount,0);
  return {reserved:event.amount,committed,received,inventory,direct,cost:inventory+direct};
}
export function operationalSchedule(world,start,end) {
  const directTypes=new Set(['reservation','session','tee','dining','event','shift']);
  return Object.values(world.entities).flatMap(entity=>{
    if(directTypes.has(entity.type)&&!(entity.type==='reservation'&&(entity.event||entity.session)))return [entity];
    if(entity.type==='order'&&Number.isFinite(entity.serviceAt)){
      return [{...entity,start:entity.serviceAt-45*60000,end:entity.serviceAt}];
    }
    if(entity.type==='task'){
      const event=world.entities[entity.event];
      if(event)return [{...entity,start:event.start,end:event.end}];
    }
    return [];
  }).filter(entity=>Number.isFinite(entity.start)&&entity.start<end&&start<entity.end&&
    !['Cancelada','Cancelado'].includes(entity.state)).sort((a,b)=>a.start-b.start||a.name.localeCompare(b.name));
}
export const isSocial = site => site?.category==='Eventos'||['club','juegos'].includes(site?.id);
export const isSport = site => ['Deportes','Golf','Hípica','Bienestar'].includes(site?.category);
export const memberCard = id => 'CTGC-'+String(id).toUpperCase();
export const blocked = (w,id) => list(w,'task').some(t=>t.site===id&&t.blocking&&t.state!=='Cerrada');
const overlaps=(entry,start,end,ignore)=>entry&&entry.id!==ignore&&entry.state!=='Cancelada'&&entry.start<end&&start<entry.end;
const reserved=(world,site,start,end,ignore)=>list(world,'reservation').some(entry=>entry.site===site&&overlaps(entry,start,end,ignore));
function memberHasConflict(world,person,start,end,ignore){
  const records=['reservation','dining','tee'].flatMap(type=>list(world,type));
  if(records.some(entry=>(entry.member===person||entry.participants?.includes(person))&&overlaps(entry,start,end,ignore)))return true;
  return list(world,'enrollment').some(entry=>entry.member===person&&overlaps(world.entities[entry.session],start,end,ignore))||
    list(world,'teeInvite').some(entry=>entry.member===person&&entry.state==='Aceptada'&&overlaps(world.entities[entry.tee],start,end,ignore));
}
const alternativeGroups=[['tenis','cubierta'],['club','salon']];
export function reservationAlternatives(world,reservation,now=Date.now()){
  if(reservation?.type!=='reservation'||reservation.state!=='Afectada'||reservation.event||reservation.session||reservation.start<now)return [];
  const duration=reservation.end-reservation.start;
  const sites=alternativeGroups.find(group=>group.includes(reservation.site))??[];
  const localDay=instant=>Math.floor((instant-5*3600000)/86400000);
  return [0,30,60,90,120].flatMap(offset=>{
    const start=reservation.start+offset*60000,end=start+duration;
    if(localDay(start)!==localDay(reservation.start)||memberHasConflict(world,reservation.member??'m1',start,end,reservation.id))return [];
    return sites.filter(site=>site!==reservation.site&&world.entities[site]?.capacity>=(reservation.guests??1)&&
      !blocked(world,site)&&!reserved(world,site,start,end,reservation.id))
      .map(site=>({site,start,duration:duration/60000}));
  }).slice(0,3);
}
export function stockAt(world,id,site) {
  const stock=world.entities[id];
  if(!stock||stock.type!=='stock')return null;
  const sku=stock.sku??stock.id;
  return list(world,'stock').find(item=>(item.sku??item.id)===sku&&item.site===site)
    ?? (!stock.site||stock.site===site?stock:null);
}
const costOf=stock=>stock.unitCost??referenceUnitCosts[stock.sku??stock.id]??0;
export const stockAvailable = (w,id) => (w.entities[id]?.qty??0) - list(w,'order')
  .filter(o=>['En cocina','Programado'].includes(o.state)).flatMap(o=>o.lines)
  .reduce((n,l)=>n+(l.state==='Pendiente'?(l.recipe[id]||0)*l.qty:0),0);
export const dishAvailable = (w,d) => d.available ?? (!d.paused&&Object.entries(d.recipe).every(([id,qty])=>stockAvailable(w,stockAt(w,id,d.site)?.id)>=qty));
const gates = {
  reserve:['member','sports','events'], tee:['member'], teeReply:['member'], dining:['member'], rescheduleDining:['member'], cancelAgenda:['member'], checkInDining:['member','waiter'], cancel:['member','sports','events'], reschedule:['member','sports','events'], schedule:['sports'], enroll:['member'], attend:['sports'],
  invite:['member','membership'], access:['security'], order:['member','waiter'], table:['waiter'],
  modify:['waiter'], service:['member'], serve:['waiter'], releaseOrder:['kitchen'], prepare:['kitchen'], ready:['kitchen'], deliver:['waiter'], pay:['pos'], close:['pos','finance'],
  purchase:['purchase'], receive:['purchase'], approvePurchase:['finance','manager'], transferStock:['purchase'], supplier:['purchase'], task:['maintenance','ops','cleaning'], serviceAsset:['maintenance'],
  advance:['maintenance','ops','cleaning','security','food','finance','purchase','hr','events'], assign:['hr','ops'], eventClose:['events'], catering:['food'], settle:['finance'], dues:['membership'], observe:['security','ops'], confirm:['security','ops'], event:['events'], eventGuest:['events'], eventTask:['events'], weddingRequest:['member'], quoteWedding:['events'], acceptWedding:['member'],
  staff:['hr'], hireStaff:['hr'], scheduleShift:['hr'], shiftAttendance:['hr'], payroll:['hr'], member:['membership'], journal:['finance'], budget:['manager'], newUnit:['manager'], menu:['food'], document:['manager'], tablePay:['member'], previewDish:['member'], pauseDish:['food'], review:['member'], requestBill:['member']
};
const check=(ok,message)=>{if(!ok)throw Error(message)};
export function apply(world, role, action, data={}, key=crypto.randomUUID(), now=new Date().toISOString(), context={memberId:'m1'}) {
  check(gates[action]?.includes(role),'Esta capacidad no está autorizada para el perfil.');
  if (Object.hasOwn(world.operations,key)) return world;
  const w=structuredClone(world);
  const get=(id,type)=>{
    const e=w.entities[id]; check(e?.type===type,'Registro no disponible.'); return e;
  };
  const add=(type,name,props={},suffix='')=>{
    const e=item(type+'-'+key+suffix,type,name,props);
    w.entities[e.id]=e;
    return e;
  };
  const text=(v)=>{const out=String(v??'').trim();check(out.length>0&&out.length<=120,'Ingresa un texto de hasta 120 caracteres.');return out};
  const qty=(v,max=10000)=>{const n=Number(v);check(Number.isInteger(n)&&n>0&&n<=max,'Cantidad fuera de rango.');return n};
  const booking=(ignore,input=data)=>{
    const site=get(input.site,'site');
    check(role==='events'?isSocial(site):role==='sports'?isSport(site):isSport(site)||isSocial(site),'Este espacio no está disponible para el perfil.');
    const start=new Date(input.start).valueOf(), end=start+qty(input.duration,720)*60000;
    check(Number.isFinite(start),'Selecciona una fecha y hora.');
    check(!blocked(w,site.id),'Instalación bloqueada.');
    check(!input.guests||qty(input.guests,500)<=site.capacity,'El grupo supera el aforo referencial de la instalación.');
    check(!reserved(w,site.id,start,end,ignore),'Existe una reserva incompatible.');
    return {site:site.id,start,end,state:'Confirmada',guests:input.guests?qty(input.guests,500):1};
  };
  const memberId=context.memberId;
  const allowedPeople=role==='member'?participantsFor(w,memberId).map(e=>e.id):[];
  const guestAtTable=role==='member'&&context.tableId;
  if(guestAtTable)check(['order','service','requestBill','tablePay','review','previewDish'].includes(action),'Esta acción requiere un perfil de socio.');
  const ownedOrder=order=>guestAtTable
    ?order.table===context.tableId&&order.tableSession===context.tableSession
    :order.member===memberId;
  const participant=()=>{
    const id=data.participant||memberId;
    check(allowedPeople.includes(id),'Participante fuera del ámbito familiar.');
    return id;
  };
  const flagBookings=(site,task)=>{
    for(const booking of ['reservation','tee','dining'].flatMap(type=>list(w,type))){
      if(booking.site!==site||booking.state!=='Confirmada'||booking.end<=Date.parse(now)||booking.event===task.event&&task.event)continue;
      booking.state='Afectada';
      if(booking.member)add('notice','Reserva afectada por una intervención',{member:booking.member,site,task:task.id,source:booking.id,state:'Aviso'},booking.id);
    }
  };
  const restoreBookings=(site)=>{
    if(blocked(w,site))return;
    for(const booking of ['reservation','tee','dining'].flatMap(type=>list(w,type))){
      if(booking.site!==site||booking.state!=='Afectada')continue;
      booking.state='Confirmada';
      if(booking.member)add('notice','Disponibilidad restablecida',{member:booking.member,site,source:booking.id,state:'Aviso'},booking.id);
    }
  };
  const memberConflict=(person,start,end,ignore)=>memberHasConflict(w,person,start,end,ignore);
  let subject;
  if(action==='reserve'){
    const time=booking();
    const person=role==='member'?participant():undefined;
    check(!person||!memberConflict(person,time.start,time.end),'Ese participante tiene otra actividad en el mismo horario.');
    subject=add('reservation',data.label||'Reserva de socio',{...time,member:person,bookedBy:person?memberId:undefined});
  }
  if(action==='tee'){
    const start=Date.parse(data.start);
    check(Number.isFinite(start)&&new Date(start).getUTCMinutes()%10===0,'Selecciona una salida en intervalos de 10 minutos.');
    check(!blocked(w,'golf'),'El campo de golf está bloqueado.');
    const invited=[...new Set(data.invited??[])];
    const group=[memberId,...invited];
    check(group.length<=4&&new Set(group).size===group.length,'Selecciona hasta tres socios distintos.');
    for(const id of group)get(id,'member');
    const sessions=list(w,'tee').filter(e=>e.state==='Confirmada'&&e.start===start);
    check(sessions.reduce((used,e)=>used+e.guests,0)+group.length<=4,'No hay cupos suficientes para esa salida.');
    check(!sessions.some(e=>e.member===memberId||list(w,'teeInvite').some(i=>i.tee===e.id&&i.member===memberId&&i.state==='Aceptada')),'Ya tienes una salida en ese horario.');
    check(!memberConflict(memberId,start,start+600000),'Ya tienes otra actividad en ese horario.');
    subject=add('tee','Salida de golf',{site:'golf',start,end:start+600000,guests:group.length,member:memberId,state:'Confirmada'});
    for(const id of invited)add('teeInvite','Invitación a golf',{tee:subject.id,site:'golf',member:id,bookedBy:memberId,state:'Pendiente',start},id);
  }
  if(action==='teeReply'){
    subject=get(data.id,'teeInvite');
    check(subject.member===memberId&&subject.state==='Pendiente','Invitación no disponible.');
    const tee=get(subject.tee,'tee');
    check(tee.state==='Confirmada','La salida se canceló.');
    check(['Aceptada','Rechazada'].includes(data.state),'Respuesta inválida.');
    if(data.state==='Aceptada')check(!list(w,'tee').some(e=>e.id!==tee.id&&e.start===tee.start&&e.state==='Confirmada'&&
      (e.member===memberId||list(w,'teeInvite').some(i=>i.tee===e.id&&i.member===memberId&&i.state==='Aceptada'))),'Ya tienes una salida en ese horario.');
    if(data.state==='Aceptada')check(!memberConflict(memberId,tee.start,tee.end),'Ya tienes otra actividad en ese horario.');
    if(data.state==='Rechazada')tee.guests--;
    subject.state=data.state;
  }
  if(['dining','rescheduleDining'].includes(action)){
    const existing=action==='rescheduleDining'?get(data.id,'dining'):null;
    if(existing)check(existing.member===memberId&&['Confirmada','Afectada'].includes(existing.state),'Reserva fuera de tu cuenta o estado.');
    const site=get(existing?.site??data.site,'site');
    const start=Date.parse(data.start),guests=qty(data.guests,30);
    const end=start+qty(data.duration,240)*60000;
    check(Number.isFinite(start),'Selecciona una hora de servicio.');
    check(!blocked(w,site.id),'El establecimiento está bloqueado.');
    const teeId=data.tee??existing?.tee;
    const group=teeId?get(teeId,'tee'):null;
    const clubDay=instant=>Math.floor((instant-5*3600000)/86400000);
    if(group)check(group.member===memberId&&group.state==='Confirmada'&&group.end<=start&&clubDay(group.start)===clubDay(start),
      'Selecciona una salida de golf propia y confirmada antes del servicio, en la misma jornada.');
    const allowedGuests=new Set([...allowedPeople,...(group?acceptedGolfGuests(w,group.id):[])]);
    const guestsSelected=[...new Set([memberId,...(Array.isArray(data.participants)?data.participants:existing?.participants??[])])];
    check(guestsSelected.length<=guests&&guestsSelected.every(id=>allowedGuests.has(id)),
      'Selecciona familiares o socios que aceptaron la salida de golf, dentro del aforo de la mesa.');
    const tables=list(w,'table').filter(t=>t.site===site.id&&(t.capacity??4)>=guests);
    const table=tables.find(t=>!list(w,'dining').some(r=>r.id!==existing?.id&&r.table===t.id&&r.state!=='Cancelada'&&r.start<end&&start<r.end));
    check(table,'No hay mesa disponible para ese grupo y horario.');
    check(!guestsSelected.some(id=>memberConflict(id,start,end,existing?.id)),'Un comensal ya tiene otra actividad en ese horario.');
    const details={site:site.id,table:table.id,member:memberId,start,end,guests,participants:guestsSelected,state:'Confirmada',tee:group?.id};
    if(existing){
      const orders=list(w,'order').filter(order=>order.dining===existing.id&&order.state!=='Cancelado');
      check(orders.every(order=>order.state==='Programado'),'Coordina con el restaurante antes de mover un pedido en preparación.');
      for(const order of orders){
        order.serviceAt=start;
        order.table=table.id;
      }
      subject=Object.assign(existing,details);
    }else subject=add('dining','Reserva de mesa',details);
  }
  if(action==='cancelAgenda'){
    subject=w.entities[data.id];
    check(['tee','dining'].includes(subject?.type)&&subject.member===memberId&&['Confirmada','Afectada'].includes(subject.state),'Reserva no disponible para cancelar.');
    if(subject.type==='dining'){
      const pending=list(w,'order').filter(o=>o.dining===subject.id&&o.state!=='Cancelado');
      check(pending.every(o=>o.state==='Programado'),'Coordina con el restaurante antes de cancelar un pedido en preparación.');
      for(const order of pending)order.state='Cancelado';
    }
    subject.state='Cancelada';
    if(subject.type==='tee')for(const i of list(w,'teeInvite'))if(i.tee===subject.id)i.state='Cancelada';
  }
  if(action==='checkInDining'){
    subject=get(data.id,'dining');
    check((role==='waiter'||subject.member===memberId)&&subject.state==='Confirmada','Reserva no disponible para llegada.');
    check(!blocked(w,subject.site),'El establecimiento está bloqueado.');
    subject.state='Llegó';
    for(const order of list(w,'order'))if(order.dining===subject.id&&order.state==='Programado'&&order.serviceAt-Date.parse(now)<=45*60000){
      order.state='En cocina';
      get(order.table,'table').state='Ocupada';
    }
  }
  if(['reschedule','cancel'].includes(action)){
    subject=get(data.id,'reservation');
    const site=get(subject.site,'site');
    check(role!=='member'||allowedPeople.includes(subject.member??'m1'),'Reserva fuera del ámbito familiar.');
    check(!subject.event&&!subject.session,'La reserva pertenece a una actividad coordinada.');
    check(role==='events'?isSocial(site):role==='sports'?isSport(site):true,'Reserva de otra área.');
    check(subject.state!=='Cancelada','Reserva cancelada.');
    if(action==='reschedule'){
      if(data.affectedSite)check(subject.state==='Afectada'&&subject.site===data.affectedSite,'La reserva afectada cambió. Revisa las opciones vigentes.');
      const time=booking(subject.id);
      check(!subject.member||!memberConflict(subject.member,time.start,time.end,subject.id),'Ese participante tiene otra actividad en el mismo horario.');
      Object.assign(subject,time,{name:data.label||subject.name});
    }
    else subject.state='Cancelada';
  }
  if(action==='schedule'){
    const b=booking();
    const teacher=get(data.staff,'staff');
    const kind=['Clase','Torneo'].includes(data.kind)?data.kind:'Clase';
    check(!list(w,'session').some(c=>c.staff===teacher.id&&c.start<b.end&&b.start<c.end),'El instructor ya tiene una actividad en ese horario.');
    subject=add('session',text(data.name),{...b,staff:teacher.id,kind,capacity:b.guests});
    add('reservation',subject.name,{...b,session:subject.id});
  }
  if(action==='enroll'){
    const session=get(data.id,'session');
    check(!blocked(w,session.site),'La instalación está bloqueada.');
    const registrations=list(w,'enrollment').filter(e=>e.session===session.id);
    check(registrations.length<session.capacity,'El cupo está completo.');
    const attendee=participant();
    check(!registrations.some(e=>e.member===attendee),'La membresía ya está inscrita.');
    check(!memberConflict(attendee,session.start,session.end),'Ese participante tiene otra actividad en el mismo horario.');
    subject=add('enrollment','Inscripción · '+session.name,{session:session.id,member:attendee,bookedBy:memberId,site:session.site,state:'Confirmada'});
  }
  if(action==='attend'){
    subject=get(data.id,'enrollment');
    check(!blocked(w,subject.site),'La instalación está bloqueada.');
    check(subject.state==='Confirmada'&&['Asistió','No asistió'].includes(data.status),'Estado de asistencia inválido.');
    subject.attendance=data.status;
    subject.attendanceAt=now;
  }
  if(action==='invite') subject=add('invite',text(data.name),{state:'Invitado',code:key.slice(0,8).toUpperCase(),member:role==='member'?memberId:undefined});
  if(action==='eventGuest'){
    const event=get(data.id,'event'),name=text(data.name);
    check(event.state!=='Cerrado','El evento ya está cerrado.');
    const guests=list(w,'invite').filter(invite=>invite.event===event.id);
    check(guests.length<event.guests,'El listado de invitados llegó al aforo reservado.');
    check(!guests.some(invite=>invite.name.toLowerCase()===name.toLowerCase()),'Ya existe un invitado con ese nombre para el evento.');
    subject=add('invite',name,{event:event.id,site:event.site,gate:'entrada',state:'Invitado',code:key.slice(0,8).toUpperCase()});
  }
  if(action==='eventTask'){
    const event=get(data.id,'event');
    check(event.state!=='Cerrado','El evento ya está cerrado.');
    check(['Eventos','Seguridad','Limpieza','Mantenimiento'].includes(data.department),'Equipo no disponible para esta tarea.');
    check(['Montaje','Logística','Inspección','Accesos'].includes(data.procedure),'Selecciona un procedimiento de evento.');
    subject=add('task',text(data.name),{event:event.id,site:event.site,department:data.department,
      procedure:data.procedure,state:'Pendiente',blocking:false});
  }
  if(action==='access'){
    const code=String(data.code??'').trim().toUpperCase();
    const invite=w.entities[data.id]??list(w,'invite').find(e=>e.code===code);
    const member=code&&list(w,'member').find(e=>memberCard(e.id)===code);
    check(invite?.type==='invite'||member,'Código de invitación o carnet no encontrado.');
    check(!data.direction||['entrada','salida'].includes(data.direction),'Selecciona entrada o salida.');
    if(member){
      check(member.state==='Activa','Membresía inactiva.');
      const last=list(w,'access').filter(e=>e.member===member.id).at(-1);
      const direction=last?.state==='Dentro'?'salida':'entrada';
      check(!data.direction||data.direction===direction,'El carnet ya registra ese movimiento.');
      subject=add('access',member.name,{state:direction==='entrada'?'Dentro':'Salió',site:'entrada',member:member.id,at:now});
    }else{
      check(invite.state!=='Salió','Visita ya finalizada.');
      const direction=invite.state==='Invitado'?'entrada':'salida';
      check(!data.direction||data.direction===direction,'La invitación ya registra ese movimiento.');
      if(invite.event&&direction==='entrada')check(get(invite.event,'event').state!=='Cerrado','El evento ya cerró el ingreso.');
      invite.state=direction==='entrada'?'Dentro':'Salió';
      add('access',invite.name,{state:invite.state,site:'entrada',invite:invite.id,event:invite.event,at:now});
      subject=invite;
    }
  }
  if(action==='table'){
    subject=get(data.id,'table');check(subject.state==='Libre','Mesa ya abierta.');subject.state='Ocupada';subject.guests=qty(data.guests,30);
  }
  if(action==='order'){
    const table=get(data.table,'table');
    if(guestAtTable)check(table.id===context.tableId&&context.tableSession,'Mesa fuera de la sesión activa.');
    const dining=data.dining?get(data.dining,'dining'):null;
    if(dining)check(!guestAtTable&&role==='member'&&dining.member===memberId&&dining.table===table.id&&['Confirmada','Llegó'].includes(dining.state),'La reserva de mesa no pertenece a este pedido.');
    const serviceAt=dining?.start;
    const scheduled=serviceAt&&dining.state!=='Llegó'&&serviceAt-Date.parse(now)>45*60000;
    const totals={};
    check(Array.isArray(data.lines)&&data.lines.length>0,'Agrega platos al pedido.');
    const lines=data.lines.map((l,index)=>{
      const d=get(l.id,'dish'), count=qty(l.qty,30);
      check(!d.paused,'El plato está pausado.');
      check(d.site===table.site,'El plato no corresponde al establecimiento.');
      const recipe={};
      for(const [id,amount] of Object.entries(d.recipe)){
        const allocated=stockAt(w,id,table.site);
        check(allocated,'El ingrediente no está disponible en este establecimiento.');
        totals[allocated.id]=(totals[allocated.id]||0)+amount*count;
        recipe[allocated.id]=(recipe[allocated.id]||0)+amount;
      }
      return {...d,recipe,id:String(index),dish:d.id,qty:count,state:'Pendiente',note:String(l.note||'').slice(0,120)};
    });
    check(Object.entries(totals).every(([id,n])=>stockAvailable(w,id)>=n),'Existencias insuficientes.');
    const customer=guestAtTable?undefined:role==='member'?memberId:data.member?get(data.member,'member').id:undefined;
    subject=add('order','Pedido '+key.slice(0,5).toUpperCase(),{site:table.site,table:table.id,lines,state:scheduled?'Programado':'En cocina',serviceAt,dining:dining?.id,at:now,total:lines.reduce((n,l)=>n+l.qty*l.price,0),member:customer,tableSession:guestAtTable?context.tableSession:undefined});
    if(!scheduled)table.state='Ocupada';
  }
  if(action==='releaseOrder'){
    subject=get(data.id,'order');
    check(subject.state==='Programado'&&subject.serviceAt-Date.parse(now)<=45*60000,'La preparación estará disponible 45 minutos antes del servicio.');
    subject.state='En cocina';
    get(subject.table,'table').state='Ocupada';
  }
  if(action==='modify'){
    subject=get(data.id,'order');const line=subject.lines.find(l=>l.id===data.line);
    check(subject.state==='En cocina'&&line?.state==='Pendiente','La línea ya está en preparación.');
    const newQty=qty(data.qty,30);
    for(const [id,n] of Object.entries(line.recipe))check(stockAvailable(w,id)>=n*(newQty-line.qty),'Existencias insuficientes para el ajuste.');
    subject.total+=(newQty-line.qty)*line.price;line.qty=newQty;line.note=String(data.note||'').slice(0,120);
  }
  if(action==='service'){
    const table=get(data.table,'table');
    if(guestAtTable)check(table.id===context.tableId&&context.tableSession,'Mesa fuera de la sesión activa.');
    subject=add('service',text(data.name),{site:table.site,table:table.id,state:'Pendiente'});
  }
  if(action==='serve'){subject=get(data.id,'service');check(subject.state==='Pendiente','Solicitud atendida.');subject.state='Atendida';}
  if(['prepare','ready','deliver','pay','tablePay'].includes(action)) {
    subject=get(data.id,'order');
    if(action==='prepare'||action==='ready'){
      const l=subject.lines.find(l=>l.id===data.line);
      check(l&&subject.state==='En cocina'&&l.state===(action==='prepare'?'Pendiente':'Preparando'),'Cambio de cocina incompatible.');
      if(action==='prepare') for(const [id,n] of Object.entries(l.recipe)){
        const stock=get(id,'stock');check(stock.qty>=n*l.qty,'Existencias insuficientes.');
        stock.qty-=n*l.qty;
        const quantity=n*l.qty,unitCost=costOf(stock);
        add('movement',stock.name,{stock:id,qty:-quantity,source:subject.id,site:subject.site,
          event:subject.event,unitCost,cost:quantity*unitCost},id);
      }
      l.state=action==='prepare'?'Preparando':'Listo';
      if(subject.lines.every(l=>l.state==='Listo'))subject.state='Listo';
    }
    if(action==='deliver'){check(subject.state==='Listo','El pedido aún no está listo.');subject.state='Entregado';}
    if(action==='pay'||action==='tablePay'){
      if(action==='tablePay')check(ownedOrder(subject)&&subject.paymentRequest==='Mercado Pago simulado'&&data.method===subject.paymentRequest,'Solicita primero el pago simulado desde la mesa.');
      check(!subject.event,'El catering se liquida en la contabilidad del evento.');
      check(subject.state==='Entregado','La cuenta debe estar entregada y pendiente.');
      const methods=['Membresía','Tarjeta simulada','Mercado Pago simulado','Efectivo'];
      const discount=action==='tablePay'?0:Number(data.discount||0);
      check(Number.isInteger(discount)&&discount>=0&&discount<=10,'Descuento fuera del límite autorizado (10%).');
      const amount=Math.round(subject.total*(100-discount)/100);
      check(action==='tablePay'||data.parts==null||['1','2'].includes(String(data.parts)),'Selecciona una o dos partes.');
      const split=action==='pay'&&Number(data.parts)===2;
      const explicitAmount=data.firstAmount!=null&&data.firstAmount!=='';
      const first=split?(explicitAmount?Number(data.firstAmount):Math.ceil(amount/2)):amount;
      if(split)check(Number.isInteger(first)&&first>0&&first<amount,'La primera parte debe ser menor que el total y mayor que cero.');
      const payments=[{amount:first,method:data.method}];
      if(split)payments.push({amount:amount-first,method:data.secondMethod||data.method});
      const grouped=new Map();
      for(const payment of payments){
        check(methods.includes(payment.method),'Método inválido.');
        grouped.set(payment.method,(grouped.get(payment.method)||0)+payment.amount);
      }
      if(grouped.has('Membresía')){
        check(subject.member,'El pedido no está asociado a una membresía.');
        get(subject.member,'member').balance+=grouped.get('Membresía');
      }
      let index=0;
      for(const [method,value] of grouped){
        add('entry','Venta gastronómica',{amount:value,site:subject.site,method,source:subject.id,
          member:method==='Membresía'?subject.member:undefined,account:method==='Membresía'?'Por cobrar':'Ingresos'},index===0?'':'-'+(index+1));
        index++;
      }
      add('receipt','Recibo '+key.slice(0,5).toUpperCase(),{amount,order:subject.id,
        method:grouped.size===1?data.method:'Pago combinado',parts:payments.map(payment=>payment.amount),payments});
      subject.state='Liquidado';
      for(const request of list(w,'service'))if(request.order===subject.id)request.state='Atendida';
      if(subject.table&&!list(w,'order').some(o=>o.table===subject.table&&o.state!=='Liquidado'))get(subject.table,'table').state='Libre';
    }
  }
  if(action==='supplier'){
    const name=text(data.name);
    check(!list(w,'supplier').some(supplier=>supplier.name.toLowerCase()===name.toLowerCase()),'Ya existe un proveedor con ese nombre.');
    subject=add('supplier',name,{contact:String(data.contact||'').slice(0,120),state:'Activo',unit:context.unitId});
  }
  if(action==='purchase'){
    const stock=get(data.stock,'stock'),supplier=get(data.supplier||'supplier1','supplier');
    check(supplier.state==='Activo','Proveedor inactivo.');
    subject=add('purchase','Compra · '+stock.name,{stock:stock.id,qty:qty(data.qty),received:0,
      state:data.requiresApproval?'Por aprobar':'Pendiente',supplier:supplier.id,site:stock.site??'bodega',unit:context.unitId});
  }
  if(action==='approvePurchase'){
    subject=get(data.id,'purchase');
    check(subject.state==='Por aprobar','La solicitud ya fue revisada.');
    subject.state='Pendiente';
    subject.approvedAt=now;
  }
  if(action==='receive'){
    subject=get(data.id,'purchase');const n=qty(data.qty);
    check(subject.state!=='Por aprobar','La solicitud debe aprobarse antes de recibir.');
    check(subject.received+n<=subject.qty,'La recepción supera la cantidad ordenada.');
    subject.received+=n;subject.state=subject.received===subject.qty?'Recibida':'Parcial';
    const stock=get(subject.stock,'stock');
    stock.qty+=n;
    add('movement','Recepción de compra',{stock:stock.id,qty:n,source:subject.id,site:stock.site??subject.site??'bodega',
      unitCost:costOf(stock),cost:costOf(stock)*n});
  }
  if(action==='transferStock'){
    const source=get(data.stock,'stock'),site=get(data.site,'site'),amount=qty(data.qty);
    const origin=source.site??'bodega';
    check(origin!==site.id,'Selecciona una ubicación distinta.');
    check(stockAvailable(w,source.id)>=amount,'El traslado supera las existencias libres.');
    const current=stockAt(w,source.id,site.id);
    const target=current?.site===site.id?current:add('stock',source.name,{
      sku:source.sku??source.id,site:site.id,unit:site.unit,qty:0,unitCost:costOf(source)},'-stock');
    source.qty-=amount;
    target.qty+=amount;
    subject=add('transfer','Traslado · '+source.name,{stock:source.id,targetStock:target.id,qty:amount,site:site.id,state:'Recibido'});
    add('movement','Salida de existencias',{stock:source.id,qty:-amount,site:origin,source:subject.id},'-out');
    add('movement','Entrada de existencias',{stock:target.id,qty:amount,site:site.id,source:subject.id},'-in');
  }
  if(action==='task'){
    const site=get(data.site,'site');subject=add('task',text(data.name),{site:site.id,assignee:data.assignee||(context.unitId?undefined:'e1'),state:'Pendiente',department:role==='cleaning'?'Limpieza':'Mantenimiento',blocking:!!data.blocking,asset:data.asset?get(data.asset,'asset').id:undefined,procedure:data.procedure||undefined});
    check(!subject.asset||w.entities[subject.asset].site===site.id,'El activo no pertenece a la instalación seleccionada.');
    if(subject.blocking)flagBookings(site.id,subject);
  }
  if(action==='serviceAsset'){
    const asset=get(data.id,'asset');
    check(assetProcedures(asset).includes(data.procedure),'Selecciona un procedimiento para este activo.');
    check(['Conforme','Requiere revisión'].includes(data.result),'Selecciona el resultado de la revisión.');
    const note=String(data.note??'').trim();
    check(note.length<=120,'La nota admite hasta 120 caracteres.');
    subject=add('assetLog',data.procedure,{asset:asset.id,site:asset.site,result:data.result,note,at:now});
    asset.lastService=now;
    if(data.result==='Requiere revisión'){
      asset.state='En revisión';
      const task=add('task','Revisar · '+asset.name,{site:asset.site,asset:asset.id,source:subject.id,
        department:'Mantenimiento',state:'Pendiente',blocking:Boolean(data.blocking)});
      if(task.blocking)flagBookings(asset.site,task);
    }
  }
  if(action==='advance'){
    subject=get(data.id,'task');
    check(role==='ops'||({cleaning:'Limpieza',maintenance:'Mantenimiento',security:'Seguridad',food:'Gastronomía',finance:'Contabilidad',purchase:'Compras',hr:'Recursos humanos',events:'Eventos'})[role]===subject.department,'Tarea de otro departamento.');
    const next={Pendiente:'En curso','En curso':'Inspección',Inspección:'Cerrada'}[subject.state];
    check(next,'La tarea ya está cerrada.');
    if(next==='Cerrada'&&subject.event){
      const related=(type)=>list(w,type).filter(e=>e.event===subject.event);
      if(subject.department==='Compras')check(related('purchase').every(e=>e.state==='Recibida'),'La recepción de catering todavía está pendiente.');
      if(subject.department==='Gastronomía')check(related('order').every(e=>['Entregado','Liquidado'].includes(e.state)),'Falta entregar el catering desde Meseros.');
      if(subject.department==='Recursos humanos')check(subject.assignee,'Asigna un empleado al evento.');
      if(subject.department==='Contabilidad')check(related('entry').filter(e=>['Por pagar','Por cobrar'].includes(e.account)).every(e=>e.settled),'Hay un cobro o pago del evento pendiente.');
    }
    if(next==='En curso'&&subject.event&&subject.department==='Limpieza'){
      subject.blocking=true;
      subject.procedure='Limpieza tras evento';
      flagBookings(subject.site,subject);
    }
    if(next==='Cerrada'&&subject.blocking&&subject.department==='Limpieza'){
      subject.inspection='Conforme';subject.inspectedAt=now;
    }
    subject.state=next;
    if(next==='Cerrada'&&subject.observation)get(subject.observation,'observation').state='Resuelta';
    if(next==='Cerrada'){
      if(subject.asset&&!list(w,'task').some(task=>task.asset===subject.asset&&task.state!=='Cerrada')){
        get(subject.asset,'asset').state='Operativo';
      }
      restoreBookings(subject.site);
    }
  }
  if(action==='observe'){
    const source=w.entities[data.camera];check(['camera','sensor'].includes(source?.type),'Fuente no disponible.');
    const kind=text(data.kind);const value=qty(data.value,999);
    subject=add('observation',kind,{site:source.site,source:source.id,value,confidence:0.91,at:now,state:'Observada'});
  }
  if(action==='confirm'){
    subject=get(data.id,'observation');check(subject.state==='Observada','Lectura ya atendida.');
    subject.state='Confirmada';
    if(subject.name==='Fuera de servicio'&&w.entities[subject.source]?.type==='camera')get(subject.source,'camera').state='Sin señal';
    const department=data.department??'Seguridad';
    check(['Seguridad','Mantenimiento','Limpieza'].includes(department),'Departamento no autorizado para recibir la alerta.');
    const task=add('task','Atender · '+subject.name,{department,site:subject.site,observation:subject.id,state:'Pendiente',blocking:!!data.blocking&&department!=='Seguridad'});
    if(task.blocking)flagBookings(subject.site,task);
  }
  if(action==='weddingRequest'){
    const place=get(data.site,'site');
    check(place.category==='Eventos','Selecciona un salón para el matrimonio.');
    const time=booking();
    subject=add('eventRequest',text(data.name),{...time,member:memberId,state:'Solicitada'});
  }
  if(action==='quoteWedding'){
    subject=get(data.id,'eventRequest');
    check(subject.state==='Solicitada','La solicitud ya tiene una cotización.');
    if(data.dish)get(data.dish,'dish');
    Object.assign(subject,{
      state:'Cotizada',budget:qty(data.budget,10000000),catering:text(data.catering),contract:text(data.contract),
      dish:data.dish||undefined,servings:data.dish?qty(data.servings,120):undefined
    });
  }
  if(action==='event'||action==='acceptWedding'){
    const quote=action==='acceptWedding'?get(data.id,'eventRequest'):null;
    if(quote)check(quote.member===memberId&&quote.state==='Cotizada','Cotización no disponible para este perfil.');
    const input=quote?{...quote,duration:(quote.end-quote.start)/60000}:data;
    const b=booking(undefined,input);
    subject=add('event',text(input.name),{
      ...b,guests:qty(input.guests,500),amount:qty(input.budget,10000000)*100,
      contract:String(input.contract||'Contrato simulado'),catering:String(input.catering||'Servicio de club'),
      request:quote?.id,member:quote?.member
    });
    if(quote){
      quote.state='Contratada';quote.event=subject.id;
      add('entry','Cobro del contrato · '+quote.name,{amount:subject.amount,account:'Por cobrar',method:'Contrato simulado',member:quote.member,event:subject.id,site:b.site},'contract');
      get(quote.member,'member').balance+=subject.amount;
    }
    add('reservation',subject.name,{...b,event:subject.id,member:quote?.member});
    add('entry','Provisión · '+subject.name,{amount:-subject.amount,account:'Por pagar',method:'Simulado',event:subject.id,site:b.site});
    if(input.dish){
      const dish=get(input.dish,'dish');
      const servings=qty(input.servings,120);
      subject.dish=dish.id;subject.servings=servings;
      for(const [id,amount] of Object.entries(dish.recipe)){
        const stock=stockAt(w,id,dish.site);
        check(stock,'La receta no tiene una existencia configurada para este establecimiento.');
        const missing=Math.max(0,amount*servings-stockAvailable(w,stock.id));
        if(missing)add('purchase','Catering · '+stock.name,{stock:stock.id,qty:missing,received:0,
          state:'Pendiente',supplier:'supplier1',event:subject.id,site:stock.site??'bodega'},id);
      }
    }
    for(const department of ['Eventos','Gastronomía','Recursos humanos','Compras','Limpieza','Contabilidad']){
      add('task',department+' · '+subject.name,{department,event:subject.id,site:b.site,state:'Pendiente'},department);
    }
  }
  if(action==='catering'){
    const event=get(data.id,'event');
    const dish=get(event.dish,'dish');const servings=event.servings;
    check(!list(w,'order').some(o=>o.event===event.id),'El catering ya fue enviado a cocina.');
    check(list(w,'purchase').filter(p=>p.event===event.id).every(p=>p.state==='Recibida'),'Faltan recepciones para el catering.');
    const recipe={};
    for(const [id,amount] of Object.entries(dish.recipe)){
      const stock=stockAt(w,id,dish.site);
      check(stock&&stockAvailable(w,stock.id)>=amount*servings,'Existencias insuficientes para el catering.');
      recipe[stock.id]=(recipe[stock.id]||0)+amount;
    }
    subject=add('order','Catering · '+event.name,{site:dish.site,event:event.id,lines:[{...dish,recipe,id:'0',dish:dish.id,qty:servings,state:'Pendiente',note:'Evento · '+event.name}],state:'En cocina',at:now,total:dish.price*servings});
  }
  if(action==='assign'){
    subject=get(data.id,'task');
    check(subject.state!=='Cerrada'&&(role==='ops'||subject.department==='Recursos humanos'),'Tarea no disponible para asignación.');
    const person=get(data.staff,'staff');
    const event=w.entities[subject.event];
    if(event){
      const overlaps=record=>record&&record.start<event.end&&event.start<record.end;
      const otherTask=list(w,'task').some(task=>task.assignee===person.id&&task.event!==event.id&&task.state!=='Cerrada'&&
        overlaps(w.entities[task.event])&&w.entities[task.event]?.state!=='Cerrado');
      const lesson=list(w,'session').some(session=>session.staff===person.id&&session.state!=='Cancelada'&&overlaps(session));
      check(!otherTask&&!lesson,'El empleado ya tiene una asignación incompatible en ese horario.');
    }
    subject.assignee=person.id;
  }
  if(action==='eventClose'){
    subject=get(data.id,'event');
    check(subject.state!=='Cerrado','Evento ya cerrado.');
    check(list(w,'task').filter(t=>t.event===subject.id).every(t=>t.state==='Cerrada'),'Quedan tareas del evento por cerrar.');
    subject.state='Cerrado';
    for(const r of list(w,'reservation'))if(r.event===subject.id)r.state='Completada';
  }
  if(action==='settle'){
    subject=get(data.id,'entry');
    check(['Por cobrar','Por pagar'].includes(subject.account)&&!subject.settled,'La cuenta ya está liquidada o no corresponde.');
    if(subject.member&&subject.account==='Por cobrar')get(subject.member,'member').balance-=subject.amount;
    const entry=add('entry',subject.account==='Por cobrar'?'Cobro simulado':'Pago simulado',{
      amount:subject.amount,account:'Tesorería',method:'Transferencia simulada',source:subject.id,site:subject.site,member:subject.member,unit:subject.unit
    });
    subject.settled=entry.id;
  }
  if(action==='dues'){
    const person=get(data.id,'member');
    const amount=qty(data.amount,100000)*100;
    person.balance+=amount;
    subject=add('entry','Cuota · '+person.name,{amount,account:'Por cobrar',method:'Cuota simulada',member:person.id,unit:'community'});
  }
  if(action==='hireStaff'){
    const unit=get(data.unit,'organization'),name=text(data.name),position=text(data.position);
    check(!list(w,'staff').some(person=>person.unit===unit.id&&person.name.toLowerCase()===name.toLowerCase()),
      'Ya existe una ficha de personal con ese nombre en la unidad.');
    subject=add('staff',name,{position,unit:unit.id,department:unit.name,state:'Activo'});
  }
  if(action==='scheduleShift'){
    const person=get(data.staff,'staff'),site=get(data.site,'site');
    const start=Date.parse(data.start),end=start+qty(data.duration,720)*60000;
    check(Number.isFinite(start),'Selecciona una fecha y hora para el turno.');
    check(!list(w,'shift').some(shift=>shift.staff===person.id&&shift.state!=='Cancelado'&&shift.start<end&&start<shift.end),
      'El empleado ya tiene un turno en ese horario.');
    subject=add('shift',text(data.name||'Turno programado'),{staff:person.id,site:site.id,
      unit:site.unit,start,end,state:'Programado'});
  }
  if(action==='shiftAttendance'){
    subject=get(data.id,'shift');
    check(['entrada','salida'].includes(data.direction),'Selecciona entrada o salida.');
    if(data.direction==='entrada'){
      check(subject.state==='Programado'&&!subject.checkInAt,'La entrada de este turno ya se registró o no está disponible.');
      subject.checkInAt=now;
      subject.state='En curso';
    }else{
      check(subject.state==='En curso'&&subject.checkInAt&&!subject.checkOutAt,'Se requiere una entrada abierta para registrar la salida.');
      subject.checkOutAt=now;
      subject.state='Completado';
    }
  }
  if(action==='staff') {
    subject=get(data.id,'staff');
    subject.state=subject.state==='Presente'?'Salida':'Presente';
    subject.attendanceAt=now;
  }
  if(action==='payroll'){
    const person=get(data.id,'staff');
    subject=add('entry','Nómina · '+person.name,{amount:-qty(data.amount,100000)*100,account:'Por pagar',method:'Simulado',staff:person.id,unit:person.unit});
  }
  if(action==='member') subject=add('member',text(data.name),{family:text(data.family),state:'Activa',balance:0});
  if(action==='journal'){
    const budget=data.budget?get(data.budget,'budget'):null;
    const task=data.task?get(data.task,'task'):null;
    check(!task||!data.event||task.event===data.event,'La intervención seleccionada pertenece a otra operación.');
    const eventId=data.event||task?.event;
    const event=eventId?get(eventId,'event'):null;
    check(!event||event.state!=='Cerrado','El evento ya está cerrado.');
    const site=task?.site??event?.site;
    subject=add('entry',text(data.name),{amount:-qty(data.amount,1000000)*100,account:'Egresos',
      method:'Simulado',budget:budget?.id,event:event?.id,task:task?.id,site,unit:site?undefined:budget?.unit??context.unitId});
  }
  if(action==='newUnit'){
    const parent=get(data.parent,'organization');
    const name=text(data.name);
    check(!list(w,'organization').some(e=>e.parent===parent.id&&e.name.toLowerCase()===name.toLowerCase()),'Ya existe una unidad con ese nombre en este contexto.');
    subject=add('organization',name,{parent:parent.id,category:parent.id==='ctgc'?'Departamento':'Unidad'});
  }
  if(action==='budget') subject=add('budget',text(data.name),{amount:qty(data.amount,1000000)*100,state:'Aprobado',unit:context.unitId});
  if(action==='document') subject=add('document',text(data.name),{state:'Vigente',unit:context.unitId});
  if(action==='previewDish'){
    subject=get(data.id,'dish');
    if(guestAtTable)check(subject.site===get(context.tableId,'table').site,'El plato no corresponde al establecimiento.');
    subject.views=(subject.views||0)+1;
  }
  if(action==='pauseDish'){
    subject=get(data.id,'dish');
    subject.paused=!subject.paused;
  }
  if(action==='requestBill'){
    const order=get(data.id,'order');
    check(ownedOrder(order)&&order.state==='Entregado'&&!order.paymentRequest,'La cuenta ya fue solicitada o aún no está lista.');
    check(['Mercado Pago simulado','Efectivo','Membresía'].includes(data.method)&&(!guestAtTable||data.method!=='Membresía'),'Método inválido.');
    order.paymentRequest=data.method;
    subject=add('service','Solicitud de cuenta',{site:order.site,table:order.table,order:order.id,state:'Pendiente',method:data.method});
  }
  if(action==='review'){
    const order=get(data.id,'order');
    check(ownedOrder(order)&&order.state==='Liquidado'&&!list(w,'review').some(r=>r.order===order.id),'Solo se admite una reseña por pedido liquidado.');
    subject=add('review','Reseña del pedido',{order:order.id,site:order.site,member:order.member,rating:qty(data.rating,5),comment:String(data.comment||'').slice(0,120)});
  }
  if(action==='menu') {subject=get(data.id,'dish');subject.price=qty(data.price,100000);}
  if(action==='close'){
    const entries=list(w,'entry').filter(e=>!e.closed&&(role==='finance'||(e.source&&e.site===data.site))&&
      (!context.unitId||entityWithinOrganization(w.entities,e,context.unitId)));
    check(entries.length>0,'No hay movimientos pendientes.');
    subject=add('close','Cierre de '+roles[role],{amount:entries.reduce((n,e)=>n+e.amount,0),unit:context.unitId});
    for(const entry of entries)entry.closed=subject.id;
  }
  check(subject,'Operación inválida.');
  w.revision++;
  w.operations[key]=subject.id;
  w.events.unshift({id:key,subject:subject.id,name:subject.name,action,role,actor:guestAtTable?context.tableId:role==='member'?memberId:context.participantId,at:now,revision:w.revision});
  return w;
}
