import sites from './sites.json' with { type: 'json' };

export const roles = {
  ops:'Centro de operaciones', member:'Socio', manager:'Gerencia', membership:'Membresías',
  finance:'Contabilidad', hr:'Recursos humanos', food:'Administración gastronómica',
  waiter:'Meseros', kitchen:'Chef / KDS', pos:'Caja / POS', purchase:'Compras y bodegas',
  sports:'Deportes', events:'Eventos', cleaning:'Limpieza', maintenance:'Mantenimiento', security:'Seguridad'
};

export const money = cents => new Intl.NumberFormat('es-EC', {style:'currency',currency:'USD'}).format(cents/100);
const item = (id,type,name,props={}) => ({id,type,name,...props});
export function seed() {
  const initial = [
    ...sites.map(([id,name,category])=>item(id,'site',name,{category,capacity:id==='salon'?120:id==='parking'?80:category==='Golf'?36:category==='Bienestar'?24:12,provenance:'Referencial'})),
    item('m1','member','Isabel Ortega',{family:'Familia Ortega',state:'Activa',balance:0}),
    item('e1','staff','Lucía Mora',{department:'Operaciones',shift:'08:00 – 16:00',state:'Programado'}),
    item('e2','staff','Mateo Arias',{department:'Gastronomía',shift:'10:00 – 18:00',state:'Programado'}),
    item('beef','stock','Lomo de res',{qty:12,unit:'porciones'}),item('potato','stock','Papas andinas',{qty:22,unit:'porciones'}),
    item('fruit','stock','Fruta fresca',{qty:0,unit:'porciones'}),
    item('steak','dish','Lomo del Hoyo 19',{site:'hoyo',station:'Parrilla',price:1890,recipe:{beef:1,potato:1}}),
    item('fruits','dish','Ensalada de frutas',{site:'snack',station:'Fríos',price:650,recipe:{fruit:1}}),
    item('fruits2','dish','Ensalada de frutas',{site:'hoyo',station:'Fríos',price:650,recipe:{fruit:1}}),
    item('mesa','table','Mesa 04',{site:'hoyo',state:'Libre'}),item('mesa2','table','Mesa 02',{site:'snack',state:'Libre'}),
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
  return {revision:0,entities:Object.fromEntries(initial.map(e=>[e.id,e])),events:[
    {id:'seed-turn',subject:'e1',name:'Turno de Operaciones programado',action:'staff',role:'hr',at:'2026-12-10T14:00:00Z',revision:0},
    {id:'seed-court',subject:'r0',name:'Práctica de academia · Racquet',action:'reserve',role:'sports',at:'2026-12-10T13:30:00Z',revision:0}
  ],operations:{}};
}
export const list = (w,type) => Object.values(w.entities).filter(e=>e.type===type);
export const blocked = (w,id) => list(w,'task').some(t=>t.site===id&&t.blocking&&t.state!=='Cerrada');
export const stockAvailable = (w,id) => w.entities[id].qty - list(w,'order')
  .filter(o=>o.state==='En cocina').flatMap(o=>o.lines)
  .reduce((n,l)=>n+(l.state==='Pendiente'?(l.recipe[id]||0)*l.qty:0),0);
export const dishAvailable = (w,d) => Object.entries(d.recipe).every(([id,qty])=>stockAvailable(w,id)>=qty);
const gates = {
  reserve:['member','sports'], cancel:['member','sports'], reschedule:['member','sports'],
  invite:['member','membership'], access:['security'], order:['member','waiter'], table:['waiter'],
  modify:['waiter'], service:['member'], serve:['waiter'], prepare:['kitchen'], ready:['kitchen'], deliver:['waiter'], pay:['pos'], close:['pos','finance'],
  purchase:['purchase'], receive:['purchase'], task:['maintenance','ops','cleaning'],
  advance:['maintenance','ops','cleaning','security','food','finance','purchase','hr','events'], observe:['security','ops'], confirm:['security','ops'], event:['events'],
  staff:['hr'], payroll:['hr'], member:['membership'], journal:['finance'], budget:['manager'], menu:['food'], document:['manager']
};
const check=(ok,message)=>{if(!ok)throw Error(message)};
export function apply(world, role, action, data={}, key=crypto.randomUUID(), now=new Date().toISOString()) {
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
  const booking=(ignore)=>{
    const site=get(data.site,'site');
    const start=new Date(data.start).valueOf(), end=start+qty(data.duration,720)*60000;
    check(Number.isFinite(start),'Selecciona una fecha y hora.');
    check(!blocked(w,site.id),'Instalación bloqueada.');
    check(!data.guests||qty(data.guests,500)<=site.capacity,'El grupo supera el aforo referencial de la instalación.');
    check(!list(w,'reservation').some(r=>r.id!==ignore&&r.site===site.id&&r.state!=='Cancelada'&&r.start<end&&start<r.end),'Existe una reserva incompatible.');
    return {site:site.id,start,end,state:'Confirmada'};
  };
  let subject;
  if(action==='reserve') subject=add('reservation',data.label||'Reserva de socio',booking());
  if(action==='reschedule') {subject=get(data.id,'reservation');check(subject.state!=='Cancelada','Reserva cancelada.');Object.assign(subject,booking(subject.id));}
  if(action==='cancel') {subject=get(data.id,'reservation');check(subject.state!=='Cancelada','Reserva ya cancelada.');subject.state='Cancelada';}
  if(action==='invite') subject=add('invite',text(data.name),{state:'Invitado',code:key.slice(0,8).toUpperCase()});
  if(action==='access'){
    subject=get(data.id,'invite');check(subject.state!=='Salió','Visita ya finalizada.');
    subject.state=subject.state==='Invitado'?'Dentro':'Salió';
    add('access',subject.name,{state:subject.state,site:'entrada',invite:subject.id,at:now});
  }
  if(action==='table'){
    subject=get(data.id,'table');check(subject.state==='Libre','Mesa ya abierta.');subject.state='Ocupada';subject.guests=qty(data.guests,30);
  }
  if(action==='order'){
    const table=get(data.table,'table');
    const totals={};
    check(Array.isArray(data.lines)&&data.lines.length>0,'Agrega platos al pedido.');
    const lines=data.lines.map((l,index)=>{
      const d=get(l.id,'dish'), count=qty(l.qty,30);
      check(d.site===table.site,'El plato no corresponde al establecimiento.');
      for(const [id,amount] of Object.entries(d.recipe)) totals[id]=(totals[id]||0)+amount*count;
      return {...d,id:String(index),dish:d.id,qty:count,state:'Pendiente',note:String(l.note||'').slice(0,120)};
    });
    check(Object.entries(totals).every(([id,n])=>stockAvailable(w,id)>=n),'Existencias insuficientes.');
    subject=add('order','Pedido '+key.slice(0,5).toUpperCase(),{site:table.site,table:table.id,lines,state:'En cocina',at:now,total:lines.reduce((n,l)=>n+l.qty*l.price,0),member:'m1'});
    table.state='Ocupada';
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
    subject=add('service',text(data.name),{site:table.site,table:table.id,state:'Pendiente'});
  }
  if(action==='serve'){subject=get(data.id,'service');check(subject.state==='Pendiente','Solicitud atendida.');subject.state='Atendida';}
  if(['prepare','ready','deliver','pay'].includes(action)) {
    subject=get(data.id,'order');
    if(action==='prepare'||action==='ready'){
      const l=subject.lines.find(l=>l.id===data.line);
      check(l&&subject.state==='En cocina'&&l.state===(action==='prepare'?'Pendiente':'Preparando'),'Cambio de cocina incompatible.');
      if(action==='prepare') for(const [id,n] of Object.entries(l.recipe)){
        const stock=get(id,'stock');check(stock.qty>=n*l.qty,'Existencias insuficientes.');
        stock.qty-=n*l.qty;
        add('movement',stock.name,{stock:id,qty:-n*l.qty,source:subject.id},id);
      }
      l.state=action==='prepare'?'Preparando':'Listo';
      if(subject.lines.every(l=>l.state==='Listo'))subject.state='Listo';
    }
    if(action==='deliver'){check(subject.state==='Listo','El pedido aún no está listo.');subject.state='Entregado';}
    if(action==='pay'){
      check(subject.state==='Entregado','La cuenta debe estar entregada y pendiente.');
      check(['Membresía','Tarjeta simulada','Efectivo'].includes(data.method),'Método inválido.');
      const discount=Number(data.discount||0);
      check(Number.isInteger(discount)&&discount>=0&&discount<=10,'Descuento fuera del límite autorizado (10%).');
      const amount=Math.round(subject.total*(100-discount)/100);
      if(data.method==='Membresía')get(subject.member,'member').balance+=amount;
      add('entry','Venta gastronómica',{amount,site:subject.site,method:data.method,source:subject.id,account:data.method==='Membresía'?'Por cobrar':'Ingresos'});
      add('receipt','Recibo '+key.slice(0,5).toUpperCase(),{amount,order:subject.id,method:data.method,parts:Number(data.parts)===2?[Math.ceil(amount/2),Math.floor(amount/2)]:[amount]});
      subject.state='Liquidado';
      if(!list(w,'order').some(o=>o.table===subject.table&&o.state!=='Liquidado'))get(subject.table,'table').state='Libre';
    }
  }
  if(action==='purchase'){const stock=get(data.stock,'stock');subject=add('purchase','Compra · '+stock.name,{stock:stock.id,qty:qty(data.qty),received:0,state:'Pendiente',supplier:'supplier1'});}
  if(action==='receive'){
    subject=get(data.id,'purchase');const n=qty(data.qty);
    check(subject.received+n<=subject.qty,'La recepción supera la cantidad ordenada.');
    subject.received+=n;subject.state=subject.received===subject.qty?'Recibida':'Parcial';
    get(subject.stock,'stock').qty+=n;add('movement','Recepción de compra',{stock:subject.stock,qty:n,source:subject.id});
  }
  if(action==='task'){
    const site=get(data.site,'site');subject=add('task',text(data.name),{site:site.id,assignee:data.assignee||'e1',state:'Pendiente',department:role==='cleaning'?'Limpieza':'Mantenimiento',blocking:!!data.blocking});
    if(subject.blocking) for(const r of list(w,'reservation'))if(r.site===site.id&&r.state==='Confirmada'&&r.end>Date.parse(now))r.state='Afectada';
  }
  if(action==='advance'){
    subject=get(data.id,'task');
    check(role==='ops'||({cleaning:'Limpieza',maintenance:'Mantenimiento',security:'Seguridad',food:'Gastronomía',finance:'Contabilidad',purchase:'Compras',hr:'Recursos humanos',events:'Eventos'})[role]===subject.department,'Tarea de otro departamento.');
    const next={Pendiente:'En curso','En curso':'Inspección',Inspección:'Cerrada'}[subject.state];
    check(next,'La tarea ya está cerrada.');subject.state=next;
    if(next==='Cerrada'&&subject.observation)get(subject.observation,'observation').state='Resuelta';
    if(next==='Cerrada'&&!blocked(w,subject.site))for(const r of list(w,'reservation'))if(r.site===subject.site&&r.state==='Afectada')r.state='Confirmada';
  }
  if(action==='observe'){
    const source=w.entities[data.camera];check(['camera','sensor'].includes(source?.type),'Fuente no disponible.');
    const kind=text(data.kind);const value=qty(data.value,999);
    subject=add('observation',kind,{site:source.site,source:source.id,value,confidence:0.91,at:now,state:'Observada'});
  }
  if(action==='confirm'){
    subject=get(data.id,'observation');check(subject.state==='Observada','Lectura ya atendida.');
    subject.state='Confirmada';
    if(subject.name==='Fuera de servicio')get(subject.source,'camera').state='Sin señal';
    add('task','Atender · '+subject.name,{department:'Seguridad',site:subject.site,observation:subject.id,state:'Pendiente'});
  }
  if(action==='event'){
    const b=booking();
    subject=add('event',text(data.name),{...b,guests:qty(data.guests,500),amount:qty(data.budget,10000000)*100,contract:String(data.contract||'Contrato simulado'),catering:String(data.catering||'Servicio de club')});
    add('reservation',subject.name,{...b,event:subject.id});
    add('entry','Provisión · '+subject.name,{amount:-subject.amount,account:'Por pagar',method:'Simulado',event:subject.id,site:b.site});
    for(const department of ['Eventos','Gastronomía','Recursos humanos','Compras','Limpieza','Contabilidad']){
      add('task',department+' · '+subject.name,{department,event:subject.id,site:b.site,state:'Pendiente'},department);
    }
  }
  if(action==='staff') {subject=get(data.id,'staff');subject.state=subject.state==='Presente'?'Salida':'Presente';}
  if(action==='payroll'){
    const person=get(data.id,'staff');
    subject=add('entry','Nómina · '+person.name,{amount:-qty(data.amount,100000)*100,account:'Por pagar',method:'Simulado',staff:person.id});
  }
  if(action==='member') subject=add('member',text(data.name),{family:text(data.family),state:'Activa',balance:0});
  if(action==='journal') subject=add('entry',text(data.name),{amount:-qty(data.amount,1000000)*100,account:'Egresos',method:'Simulado'});
  if(action==='budget') subject=add('budget',text(data.name),{amount:qty(data.amount,1000000)*100,state:'Aprobado'});
  if(action==='document') subject=add('document',text(data.name),{state:'Vigente'});
  if(action==='menu') {subject=get(data.id,'dish');subject.price=qty(data.price,100000);}
  if(action==='close'){
    const entries=list(w,'entry').filter(e=>!e.closed&&(role==='finance'||(e.source&&e.site===data.site)));
    check(entries.length>0,'No hay movimientos pendientes.');
    subject=add('close','Cierre de '+roles[role],{amount:entries.reduce((n,e)=>n+e.amount,0)});
    for(const entry of entries)entry.closed=subject.id;
  }
  check(subject,'Operación inválida.');
  w.revision++;
  w.operations[key]=subject.id;
  w.events.unshift({id:key,subject:subject.id,name:subject.name,action,role,at:now,revision:w.revision});
  return w;
}
