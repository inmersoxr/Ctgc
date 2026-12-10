import React,{useEffect,useState,lazy,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity, ArrowDownRight, ArrowUpRight, Bell, Box, Building2, CalendarDays, Camera, ChevronDown, ChevronRight, CircleHelp, ClipboardList, Clock3, Command, Flag, Layers3, ListChecks, MapPin, Play, Radio, ShieldCheck, SlidersHorizontal, Users, Utensils, Wallet, Wrench, X} from 'lucide-react';
import {blocked,dishAvailable,list,money,roles} from './world.mjs';
import {changes,read,reset,write} from './storage.mjs';
import './style.css';
const Twin=lazy(()=>import('./Twin.jsx'));
const dates=new Intl.DateTimeFormat('es-EC',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Guayaquil'});
const names={reserve:'Reserva confirmada',cancel:'Reserva cancelada',reschedule:'Reserva reprogramada',order:'Pedido enviado',prepare:'Preparación iniciada',ready:'Plato listo',deliver:'Pedido entregado',pay:'Cuenta liquidada',task:'Tarea registrada',advance:'Tarea actualizada',observe:'Observación recibida',confirm:'Alerta confirmada',invite:'Invitación emitida',access:'Acceso registrado',purchase:'Compra registrada',receive:'Recepción registrada',event:'Evento programado',member:'Membresía creada'};
const shortcuts=[
  ['ops','Vista general',Layers3],['sports','Reservas',CalendarDays],['events','Eventos',Flag],
  ['food','Gastronomía',Utensils],['maintenance','Mantenimiento',Wrench],['security','Seguridad',ShieldCheck],['finance','Contabilidad',Wallet]
];
const nextTask={Pendiente:'Iniciar','En curso':'Enviar a inspección',Inspección:'Cerrar tras inspección'};
const firstDash=[
  ['Tenis exterior','Deportes','Disponible',CalendarDays],['Piscina temperada','Bienestar','Operativo',Activity],
  ['Hoyo 19','Gastronomía','En servicio',Utensils]
];
function Tag({children}) {
  return <span className={'tag '+(/Bloqueada|Afectada|Observada|Sin señal|Agotado/.test(children)?'amber':'')}><i/>{children}</span>;
}
function Card({title,icon:Icon,children,action,className=''}) {
  return <section className={'card '+className}><header className="card-head"><div>{Icon&&<Icon size={17}/>}<h2>{title}</h2></div>{action}</header>{children}</section>;
}
function Rows({data,empty='Todavía no hay registros.',render}) {
  return data.length?<div className="rows">{data.map(e=><div className="row" key={e.id}>{render(e)}</div>)}</div>:<p className="empty">{empty}</p>;
}
function Field({name,label,options,type='text',defaultValue,required=true,min}) {
  return <label className="field">{label}{options?<select name={name} required={required} defaultValue={defaultValue}>{options.map(o=>Array.isArray(o)?<option value={o[0]} key={o[0]}>{o[1]}</option>:<option key={o}>{o}</option>)}</select>:<input name={name} type={type} defaultValue={defaultValue} required={required} min={min} maxLength={120}/>}</label>;
}
const opts=arr=>arr.map(e=>[e.id,e.name]);
const formData=e=>Object.fromEntries(new FormData(e.currentTarget));
const future=()=>new Date(Date.now()-5*3600000+86400000).toISOString().slice(0,16);
const ecuadorTime=s=>s+'-05:00';
function Form({label,onSubmit,children}) {
  return <form className="form" onSubmit={e=>{e.preventDefault();onSubmit(formData(e));}}>{children}<button className="primary">{label}<ArrowUpRight size={15}/></button></form>;
}
function Global({w,role,select,go,selected,run,spatialOnly=false}) {
  const [layer,setLayer]=useState('Instalaciones');
  const [showLayers,setShowLayers]=useState(false);
  const [interior,setInterior]=useState('');
  const all=list(w,'site');
  const reservations=list(w,'reservation');
  const current=w.entities[selected];
  const site=current?.site||current?.id;
  const related=reservations.filter(r=>r.site===site&&r.state!=='Cancelada');
  const tasks=list(w,'task').filter(t=>t.site===site&&t.state!=='Cerrada');
  const observations=list(w,'observation').filter(o=>o.site===site);
  const occupancy=new Map();
  for(const o of list(w,'observation'))if(o.state==='Confirmada'&&['Ocupación','Conteo anónimo','Flujo agregado','Congestión','Estacionamiento'].includes(o.name))occupancy.set(o.site,o.value);
  const layers=['Instalaciones','Deportes','Gastronomía','Eventos','Reservas','Ocupación','Personal','Operaciones','Limpieza','Mantenimiento','Seguridad','Cámaras','Sensores','Activos','Infraestructura','Riego','Estacionamientos','Incidencias','Indicadores'].filter(x=>role!=='member'||['Instalaciones','Deportes','Gastronomía','Eventos','Reservas'].includes(x));
  const siteHas={
    Deportes:e=>['Deportes','Golf','Hípica'].includes(e.category),Reservas:e=>reservations.some(r=>r.site===e.id&&r.state!=='Cancelada'),
    Ocupación:e=>list(w,'observation').some(o=>o.site===e.id&&o.state==='Confirmada'),Personal:e=>list(w,'task').some(t=>t.site===e.id&&t.assignee),
    Limpieza:e=>list(w,'task').some(t=>t.site===e.id&&t.department==='Limpieza'),Mantenimiento:e=>list(w,'task').some(t=>t.site===e.id&&t.department==='Mantenimiento'),
    Seguridad:e=>list(w,'camera').some(c=>c.site===e.id),Sensores:e=>list(w,'sensor').some(c=>c.site===e.id),Activos:e=>list(w,'asset').some(c=>c.site===e.id),
    Infraestructura:e=>['tecnica','bodega','admin'].includes(e.id),Riego:e=>e.id==='golf',Estacionamientos:e=>e.id==='parking',
    Incidencias:e=>blocked(w,e.id)||list(w,'observation').some(o=>o.site===e.id&&o.state!=='Resuelta'),
    Indicadores:e=>['tenis','hoyo','piscina','parking'].includes(e.id),Operaciones:e=>list(w,'task').some(t=>t.site===e.id&&t.state!=='Cerrada')
  };
  const pins=layer==='Cámaras'?list(w,'camera'):layer==='Activos'?list(w,'asset'):layer==='Sensores'?list(w,'sensor'):layer==='Instalaciones'?all.filter(e=>['tenis','golf','club','piscina','hipica','hoyo'].includes(e.id)):all.filter(e=>(siteHas[layer]??(e=>e.category===layer))(e));
  const count=all.filter(e=>!blocked(w,e.id)).length;
  const alerts=list(w,'observation').filter(o=>o.state!=='Resuelta').length;
  const entries=list(w,'entry').reduce((n,e)=>n+e.amount,0);
  const metrics=[['Instalaciones operativas',count+'/'+all.length,Building2,'Infraestructura'],['Reservas activas',reservations.filter(e=>e.state==='Confirmada').length,CalendarDays,'Agenda del club'],['Alertas abiertas',alerts,Radio,'Seguridad y operación'],['Balance simulado',money(entries),Wallet,'Contabilidad']];
  return <>
    {!spatialOnly&&<div className="metrics">{metrics.map(([label,value,Icon,sub])=><article className="metric" key={label}><span className="metric-icon"><Icon size={17}/></span><span>{label}</span><strong>{value}</strong><small>{sub}</small></article>)}</div>}
    <div className="operations-grid">
      <Card className="twin-card" title="Gemelo digital" icon={Box} action={<div className="inline"><span className="live"><i/> 3D interactivo</span><button className="icon" title="Capas" onClick={()=>setShowLayers(v=>!v)}><SlidersHorizontal size={17}/></button></div>}>
        <Suspense fallback={<div className="scene"/>}><Twin selected={selected} interior={interior===site?interior:null} onSelect={id=>{if(role!=='member'||w.entities[id]?.type==='site')select(id);}} markers={pins.map(e=>({...e,warning:blocked(w,e.id),heat:layer==='Ocupación'||layer==='Estacionamientos'?occupancy.get(e.id):undefined}))}>
          <div className="scene-top"><span><MapPin size={13}/> Cuenca, Ecuador</span><span>Distribución referencial</span></div>
          {layer==='Ocupación'&&<span className="heat-legend">Intensidad de ocupación · observaciones simuladas</span>}{showLayers&&<label className="layer-select">Capas<select value={layers.includes(layer)?layer:'Instalaciones'} onChange={e=>setLayer(e.target.value)}>{layers.map(x=><option key={x}>{x}</option>)}</select></label>}
          <span className="scene-bottom">Arrastra para orbitar · desplaza para acercar</span>
        </Twin></Suspense>
        <div className="twin-footer"><span><i/> Modelo del Mundo conectado</span><select aria-label="Enfocar instalación" value={site||''} onChange={e=>select(e.target.value)}><option value="">Seleccionar instalación</option>{all.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></div>
      </Card>
      <div className="side-stack">
        <Card title={current?'Ficha de instalación':'Estado del recinto'} icon={Activity} action={current?<button className="icon" aria-label="Cerrar ficha" onClick={()=>select('')}><X size={17}/></button>:<span className="subtle">{all.length} zonas</span>}>
          {current?<div className="site-info"><small>{current.category||current.type}</small><h3>{current.name}</h3><Tag>{blocked(w,site)?'Bloqueada':current.state||'Disponible'}</Tag><dl><dt>Aforo referencial</dt><dd>{w.entities[site]?.capacity??'—'}</dd><dt>Reservas</dt><dd>{related.length}</dd>{role!=='member'&&<><dt>Órdenes abiertas</dt><dd>{tasks.length}</dd><dt>Observaciones</dt><dd>{observations.length}</dd><dt>Ocupación observada</dt><dd>{occupancy.get(site)??'—'}</dd></>}</dl>
            {['club','hoyo','salon','cocina'].includes(current.id)&&<button className="outline" onClick={()=>setInterior(interior===site?'':site)}>{interior===site?'Cerrar vista interior':'Ver interior'}</button>}{role==='ops'&&<><button className="outline" onClick={()=>run('task',{site,name:'Inspección solicitada desde 3D',blocking:false})}>Solicitar inspección</button>{list(w,'camera').filter(c=>c.site===site).map(c=><button className="link" key={c.id} onClick={()=>go('security',c.id)}><Camera size={14}/> {c.name}</button>)}</>}
          </div>:<Rows data={firstDash.map(([name,category,state,Icon],index)=>({id:['tenis','piscina','hoyo'][index],name,category,state,Icon}))} render={e=><><span className="row-icon"><e.Icon size={16}/></span><button className="plain row-main" onClick={()=>select(e.id)}><b>{e.name}</b><small>{e.category}</small></button><Tag>{blocked(w,e.id)?'Bloqueada':e.state}</Tag></>}/>}
        </Card>
        {role!=='member'&&<Card title="Actividad reciente" icon={Clock3} action={<span className="subtle">En vivo</span>}><Rows data={w.events.slice(0,4)} empty="Las operaciones del escenario aparecerán aquí." render={e=><><span className="row-icon"><Activity size={15}/></span><div className="row-main"><b>{names[e.action]||e.name}</b><small>{e.name} · {roles[e.role]}</small></div></>}/></Card>}
      </div>
    </div>
  </>;
}
function Booking({w,run}) {
  const [editing,setEditing]=useState(null);
  const places=list(w,'site').filter(e=>['Deportes','Golf','Hípica','Bienestar'].includes(e.category));
  return <div className="work-grid">
    <Card title={editing?'Reprogramar reserva':'Nueva reserva'} icon={CalendarDays}>
      <Form key={editing?.id||'new'} label={editing?'Guardar horario':'Confirmar reserva'} onSubmit={d=>run(editing?'reschedule':'reserve',{...d,id:editing?.id,start:ecuadorTime(d.start)}).then(ok=>ok&&setEditing(null))}>
        <Field name="site" label="Instalación" options={opts(places)} defaultValue={editing?.site}/>
        <Field name="label" label="Actividad" options={['Reserva de socio','Clase de academia','Torneo']}/>
        <Field name="start" label="Horario · Ecuador" type="datetime-local" defaultValue={future()}/>
        <Field name="duration" label="Duración en minutos" type="number" min={1} defaultValue={60}/>
      </Form>
    </Card>
    <Card title="Agenda del club" icon={CalendarDays}>
      <Rows data={list(w,'reservation').filter(e=>!e.event)} render={e=><><div className="row-main"><b>{w.entities[e.site].name}</b><small>{dates.format(e.start)} · {e.name}</small></div><Tag>{e.state}</Tag>{e.state!=='Cancelada'&&<><button className="outline" onClick={()=>setEditing(e)}>Reprogramar</button><button className="link" onClick={()=>run('cancel',{id:e.id})}>Cancelar</button></>}</>}/>
      <Rows data={list(w,'academy')} render={e=><div className="row-main"><b>{e.name}</b><small>{e.instructor} · {e.state}</small></div>}/>
    </Card>
  </div>;
}
function Food({w,role,run}) {
  const [site,setSite]=useState('hoyo'),[cart,setCart]=useState({}),[note,setNote]=useState(''),[sound,setSound]=useState(false),[station,setStation]=useState('');
  const orders=list(w,'order').filter(e=>e.site===site);
  const dishes=list(w,'dish').filter(e=>e.site===site);
  const tables=list(w,'table').filter(e=>e.site===site);
  const [audio] = useState(()=>({context:null}));
  useEffect(()=>()=>{audio.context?.close();},[audio]);
  useEffect(()=>{
    if(!sound||role!=='kitchen'||w.events[0]?.action!=='order'||w.entities[w.events[0].subject]?.site!==site)return;
    const c=audio.context;
    if(!c)return;
    const o=c.createOscillator(),g=c.createGain();
    o.frequency.value=680;g.gain.value=.05;o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+.2);
  },[w.revision]);
  return <><div className="toolbar"><label>Establecimiento <select value={site} onChange={e=>{setSite(e.target.value);setCart({});setStation('');}}><option value="hoyo">Hoyo 19</option><option value="snack">Snack Bar de Tenis</option></select></label>{role==='kitchen'&&<><label>Estación <select value={station} onChange={e=>setStation(e.target.value)}><option value="">Todas</option>{[...new Set(dishes.map(d=>d.station))].map(x=><option key={x}>{x}</option>)}</select></label><button className="outline" onClick={()=>{if(!sound){audio.context??=new AudioContext();audio.context.resume();}setSound(!sound);}}>{sound?'Silenciar alertas':'Activar sonido'}</button></>}</div>
    {(role==='member'||role==='waiter'||role==='food')&&<div className="work-grid">
      <Card title={role==='food'?'Carta y recetas':'Carta digital'} icon={Utensils}><div className="menu">{dishes.map(d=><article key={d.id}><div className="dish-art"><img src={import.meta.env.BASE_URL+'media/'+(d.id==='steak'?'steak':'fruit')+'.webp'} alt={d.name+' · imagen referencial'}/></div><small>{d.station} · Imagen referencial</small><h3>{d.name}</h3><p>{Object.keys(d.recipe).map(id=>w.entities[id].name).join(' · ')}</p><strong>{money(d.price)}</strong>
      {role==='food'?<Form label="Guardar precio" onSubmit={data=>run('menu',{...data,id:d.id})}><Field name="price" label="Precio en centavos" type="number" min={1} defaultValue={d.price}/></Form>:<button className="outline" disabled={!dishAvailable(w,d)} onClick={()=>setCart({...cart,[d.id]:(cart[d.id]||0)+1})}>{dishAvailable(w,d)?'Agregar al pedido':'Agotado'}</button>}</article>)}</div></Card>
      {role==='food'?<Records w={w} type="stock" title="Inventario de cocina"/>:<Card title={role==='waiter'?'Comanda y mesas':'Mi pedido'} icon={ClipboardList}>
        <div className="cart">{Object.entries(cart).map(([id,n])=><div className="row" key={id}><b className="row-main">{n} × {w.entities[id].name}</b><button className="link" onClick={()=>setCart(Object.fromEntries(Object.entries({...cart,[id]:n-1}).filter(([,q])=>q>0)))}>Quitar</button></div>)}</div>
        <Form label="Enviar a cocina" onSubmit={d=>run('order',{table:d.table,lines:Object.entries(cart).map(([id,qty])=>({id,qty,note}))}).then(ok=>{if(ok){setCart({});setNote('');}})}>
          <Field name="table" label="Mesa" options={opts(tables)}/><label className="field">Personalización<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Sin sal, alergias…" maxLength={120}/></label>
        </Form>
        {role==='member'&&<Form label="Solicitar atención" onSubmit={d=>run('service',d)}><Field name="table" label="Mesa de la solicitud" options={opts(tables)}/><Field name="name" label="Tipo de atención" options={['Solicitar mesero','Solicitar cuenta','Solicitar agua']}/></Form>}
        {role==='waiter'&&<div className="table-plan">{tables.map(t=><button className="outline" key={t.id} disabled={t.state!=='Libre'} onClick={()=>run('table',{id:t.id,guests:2})}>{t.name} · {t.state}</button>)}</div>}
      </Card>}
    </div>}
    <Card title={role==='kitchen'?'Pedidos de preparación':role==='pos'?'Cuentas y liquidaciones':'Seguimiento de pedidos'} icon={ListChecks} action={role==='pos'&&<button className="outline" onClick={()=>run('close',{site})}>Cerrar caja</button>}>
      <div className="tickets">{orders.filter(o=>role!=='kitchen'||(o.state==='En cocina'&&o.lines.some(l=>!station||l.station===station))).map(o=><article key={o.id}><header><h3>{o.name}</h3><Tag>{o.state}</Tag></header><small>{w.entities[o.table].name} · {dates.format(new Date(o.at))}</small>
      {o.lines.filter(l=>!station||l.station===station).map(l=><div className="ticket-line" key={l.id}><b>{l.qty} × {l.name}</b><small>{l.station} · {l.state}{l.note?' · '+l.note:''}</small>{role==='waiter'&&l.state==='Pendiente'&&<Form label="Modificar comanda" onSubmit={d=>run('modify',{...d,id:o.id,line:l.id})}><Field name="qty" label="Cantidad" type="number" min={1} defaultValue={l.qty}/><Field name="note" label="Observaciones" required={false} defaultValue={l.note}/></Form>}{role==='kitchen'&&l.state!=='Listo'&&<button className="outline" onClick={()=>run(l.state==='Pendiente'?'prepare':'ready',{id:o.id,line:l.id})}>{l.state==='Pendiente'?'Iniciar':'Marcar listo'}</button>}</div>)}
      {role==='waiter'&&o.state==='Listo'&&<button className="primary" onClick={()=>run('deliver',{id:o.id})}>Confirmar entrega</button>}
      {role==='pos'&&o.state==='Entregado'&&<Form label={'Liquidar '+money(o.total)} onSubmit={d=>run('pay',{...d,id:o.id})}><Field name="method" label="Forma de pago" options={['Membresía','Tarjeta simulada','Efectivo']}/><Field name="discount" label="Descuento (%)" type="number" min={0} defaultValue={0}/><Field name="parts" label="Dividir recibo" options={[[1,'Una parte'],[2,'Dos partes']]}/></Form>}
      </article>)}</div>
      {!orders.length&&<p className="empty">Aún no hay pedidos en este establecimiento.</p>}
    </Card>{role==='waiter'&&<Records w={w} type="service" title="Solicitudes de atención" filter={e=>e.site===site} actions={e=>e.state==='Pendiente'&&<button className="outline" onClick={()=>run('serve',{id:e.id})}>Marcar atendida</button>}/>}{role==='pos'&&<Records w={w} type="receipt" title="Recibos simulados" filter={e=>w.entities[e.order]?.site===site}/>}{role==='food'&&<DepartmentTasks w={w} run={run} department="Gastronomía"/>}
  </>;
}
function Records({w,type,title,actions,filter=()=>true,extra}) {
  const arr=list(w,type).filter(filter);
  return <Card title={title} icon={ClipboardList} action={extra}><Rows data={arr} render={e=><><div className="row-main"><b>{e.name}</b><small>{[e.site&&w.entities[e.site]?.name,e.department,e.family,e.category,e.shift,e.code,e.method,e.account,e.contract,e.catering,e.qty!=null&&e.qty+' '+(e.unit||'unidades'),e.amount!=null&&money(e.amount),e.balance!=null&&'Saldo '+money(e.balance),e.guests&&e.guests+' asistentes'].filter(Boolean).join(' · ')}</small></div>{e.state&&<Tag>{e.state}</Tag>}{actions?.(e)}</>}/></Card>;
}
function DepartmentTasks({w,run,department}) {
  return <Records w={w} type="task" title="Coordinación del departamento" filter={e=>e.department===department} actions={e=>nextTask[e.state]&&<button className="outline" onClick={()=>run('advance',{id:e.id})}>{nextTask[e.state]}</button>}/>;
}
function TaskBoard({w,role,run}) {
  const department={maintenance:'Mantenimiento',cleaning:'Limpieza',security:'Seguridad'}[role];
  return <div className="work-grid">
    {role!=='security'&&<Card title={role==='maintenance'?'Nueva orden de trabajo':'Asignar tarea'} icon={Wrench}><Form label="Crear tarea" onSubmit={d=>run('task',d)}>
      <Field name="name" label="Descripción"/><Field name="site" label="Instalación" options={opts(list(w,'site'))}/><Field name="assignee" label="Responsable" options={opts(list(w,'staff'))}/><label className="check"><input type="checkbox" name="blocking"/> Bloquear disponibilidad</label>
    </Form></Card>}
    <Records w={w} type="task" title="Órdenes y tareas" filter={e=>!department||e.department===department} actions={e=>nextTask[e.state]&&<button className="outline" onClick={()=>run('advance',{id:e.id})}>{nextTask[e.state]}</button>}/>
    {role==='maintenance'&&<Records w={w} type="asset" title="Registro de activos"/>}
  </div>;
}
function Security({w,run,selected,select,go}) {
  const cameras=list(w,'camera');
  return <><Card title="Centro de videovigilancia" icon={Camera} action={<span className="live"><i/> CCTV simulado</span>}>
    <div className="camera-wall">{cameras.map(e=><article key={e.id} className={selected===e.id?'selected-camera':''}><div className="camera-feed"><video muted loop playsInline controls preload="metadata" src={import.meta.env.BASE_URL+'media/'+e.stream+'.webm'}/><span>● SIMULACIÓN</span></div><b>{e.name}</b><small>{e.state} · {e.coverage}</small><button className="link" onClick={()=>{select(e.id);go('ops',e.id);}}><MapPin size={14}/> Localizar en 3D</button></article>)}</div>
  </Card><div className="work-grid"><Card title="Percepción y telemetría" icon={Radio}><Form label="Emitir observación" onSubmit={d=>run('observe',d)}>
    <Field name="camera" label="Fuente" options={opts([...cameras,...list(w,'sensor')])} defaultValue={selected}/><Field name="kind" label="Medición" options={['Conteo anónimo','Ocupación','Flujo agregado','Congestión','Estacionamiento','Temperatura','Incidencia','Fuera de servicio']}/><Field name="value" label="Lectura simulada" type="number" min={1} defaultValue={12}/>
  </Form></Card><Card title="Observaciones" icon={Activity}><Rows data={list(w,'observation')} render={e=><><div className="row-main"><b>{e.name} · {e.value}</b><small>{w.entities[e.source].name} · {dates.format(new Date(e.at))} · {e.confidence*100}% de confianza simulada</small></div><Tag>{e.state}</Tag>{e.state==='Observada'&&<button className="outline" onClick={()=>run('confirm',{id:e.id})}>Confirmar y asignar</button>}</>}/></Card>
  <Records w={w} type="invite" title="Control de accesos" actions={e=>e.state!=='Salió'&&<button className="outline" onClick={()=>run('access',{id:e.id})}>{e.state==='Invitado'?'Validar entrada':'Registrar salida'}</button>}/>
  <Records w={w} type="access" title="Historial de accesos"/>
  </div><TaskBoard w={w} role="security" run={run}/></>;
}
function Management({w,role,run}) {
  if(role==='maintenance'||role==='cleaning')return <TaskBoard {...{w,role,run}}/>;
  const config={
    membership:['Alta familiar','member',[['name','Nombre del socio'],['family','Familia']]],
    finance:['Registrar egreso','journal',[['name','Concepto'],['amount','USD','number']]],
    manager:['Nuevo presupuesto','budget',[['name','Concepto'],['amount','USD','number']]],
    purchase:['Solicitud de compra','purchase',[['stock','Insumo',opts(list(w,'stock'))],['qty','Cantidad','number']]],
    events:['Programar evento','event',[['name','Nombre del evento'],['site','Salón',opts(list(w,'site').filter(e=>e.category==='Eventos'))],['start','Inicio · Ecuador','datetime-local'],['duration','Duración en minutos','number'],['guests','Asistentes','number'],['budget','Presupuesto USD','number'],['contract','Referencia de contrato'],['catering','Servicio de catering']]]
  };
  const spec=config[role];
  return <div className="work-grid">
    {spec&&<Card title={spec[0]} icon={ClipboardList}><Form label="Guardar" onSubmit={data=>run(spec[1],{...data,...(data.start?{start:ecuadorTime(data.start)}:{})})}>{spec[2].map(([name,label,f])=><Field key={name} {...{name,label}} options={Array.isArray(f)?f:undefined} type={typeof f==='string'?f:undefined} min={1} defaultValue={f==='datetime-local'?future():undefined}/>)}</Form></Card>}
    {role==='membership'&&<><Records w={w} type="member" title="Socios y familias"/><Records w={w} type="agreement" title="Convenios"/><Invite w={w} run={run}/></>}
    {role==='hr'&&<><Records w={w} type="staff" title="Equipo · turnos y asistencia" actions={e=><button className="outline" onClick={()=>run('staff',{id:e.id})}>{e.state==='Presente'?'Registrar salida':'Marcar asistencia'}</button>}/><Card title="Nómina simulada" icon={Wallet}><Form label="Registrar nómina" onSubmit={d=>run('payroll',d)}><Field name="id" label="Empleado" options={opts(list(w,'staff'))}/><Field name="amount" label="Importe USD" type="number" min={1}/></Form></Card><DepartmentTasks w={w} run={run} department="Recursos humanos"/></>}
    {role==='finance'&&<><Records w={w} type="entry" title="Libro de movimientos" extra={<button className="outline" onClick={()=>run('close',{})}>Conciliar y cerrar</button>}/><Records w={w} type="close" title="Cierres"/><Records w={w} type="receipt" title="Recibos"/><DepartmentTasks w={w} run={run} department="Contabilidad"/></>}
    {role==='manager'&&<><Records w={w} type="budget" title="Presupuestos"/><Card title="Documentos y contratos" icon={ClipboardList}><Form label="Registrar documento" onSubmit={d=>run('document',d)}><Field name="name" label="Documento"/></Form><Rows data={list(w,'document')} render={e=><b>{e.name}</b>}/></Card><Records w={w} type="entry" title="Ingresos y egresos"/><Card title="Auditoría operativa" icon={Activity}><Rows data={w.events.slice(0,20)} render={e=><div className="row-main"><b>{names[e.action]||e.action}</b><small>{e.name} · {roles[e.role]}</small></div>}/></Card></>}
    {role==='events'&&<><Card title="Salón principal" icon={Flag}><img className="venue-photo" src={import.meta.env.BASE_URL+'media/salon.webp'} alt="Salón de eventos, imagen referencial"/><p className="empty">Imagen referencial · consulta la capacidad y la agenda al programar.</p></Card><Records w={w} type="event" title="Salones y eventos"/><DepartmentTasks w={w} run={run} department="Eventos"/></>}
    {role==='purchase'&&<><Records w={w} type="purchase" title="Órdenes y recepción" actions={e=>e.received<e.qty&&<Form label="Recibir" onSubmit={d=>run('receive',{id:e.id,qty:d.qty})}><Field name="qty" label="Unidades" type="number" min={1} defaultValue={e.qty-e.received}/></Form>}/><Records w={w} type="stock" title="Existencias"/><Records w={w} type="supplier" title="Proveedores"/><Records w={w} type="movement" title="Movimientos"/><DepartmentTasks w={w} run={run} department="Compras"/></>}
  </div>;
}
function Invite({w,run}) {
  return <Card title="Invitaciones" icon={Users}><Form label="Emitir invitación" onSubmit={d=>run('invite',d)}><Field name="name" label="Nombre del invitado"/></Form><Rows data={list(w,'invite')} render={e=><><div className="row-main"><b>{e.name}</b><small>Código {e.code}</small></div><Tag>{e.state}</Tag></>}/></Card>;
}
const intros={ops:'Supervisa instalaciones, servicios y actividad del club desde un mismo entorno.',member:'Reserva, consulta tus servicios y organiza tu próxima visita.',manager:'Supervisión institucional, trazabilidad y decisiones operativas.',membership:'Familias, beneficios, convenios e invitados.',finance:'Movimientos, cuentas, recibos y cierres simulados.',hr:'Turnos y coordinación del personal del club.',food:'Carta, recetas y existencias por establecimiento.',waiter:'Mesas, comandas y entrega de pedidos.',kitchen:'Preparación por estación y seguimiento de comandas.',pos:'Liquidación de cuentas y cierre de caja.',purchase:'Abastecimiento, recepción y movimientos de bodega.',sports:'La agenda de instalaciones, clases y torneos.',events:'Coordina salones, catering y equipos del club.',cleaning:'Tareas, desinfección e inspección por instalación.',maintenance:'Activos, órdenes de trabajo y disponibilidad.',security:'Accesos, cámaras y observaciones del recinto.'};
const tour=[['ops','Explora el recinto y selecciona una instalación.'],['sports','Reserva una cancha y comprueba su agenda.'],['maintenance','Crea un bloqueo, completa la inspección y reabre.'],['member','Envía un pedido de Hoyo 19.'],['kitchen','Activa el sonido y prepara el pedido.'],['waiter','Confirma la entrega.'],['pos','Liquida el pedido con cargo a la membresía.'],['security','Simula una observación y localízala en el gemelo.']];
function App(){
  const [w,setW]=useState(null),[role,setRole]=useState('ops'),[selected,select]=useState(''),[toast,setToast]=useState(''),[memberTab,setMemberTab]=useState('reservas'),[opsTab,setOpsTab]=useState('recinto'),[guide,setGuide]=useState(-1),[busy,setBusy]=useState(false),[dialog,setDialog]=useState('');
  const changeRole=(r,id='')=>{setRole(r);select(id);setOpsTab('recinto');if(r==='member')setMemberTab('reservas');window.scrollTo(0,0);};
  useEffect(()=>{
    const sync=()=>read().then(setW).catch(e=>setToast(e.message));
    sync();changes.addEventListener('message',sync);
    window.addEventListener('focus',sync);
    return ()=>{changes.removeEventListener('message',sync);window.removeEventListener('focus',sync);};
  },[]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),4200);return ()=>clearTimeout(timer);},[toast]);
  async function run(action,data){
    if(busy)return false;
    setBusy(true);
    try{
      const next=await write(role,action,data);
      setW(next);setToast(names[action]||'Operación guardada');return true;
    }catch(e){setToast(e.message);return false;}finally{setBusy(false);}
  }
  function step(i){
    setGuide(i);
    if(tour[i]){
      changeRole(tour[i][0]);
      if(i===3)setMemberTab('carta');
    }
  }
  if(!w)return <p role="status">{toast||'Abriendo Entity Intelligent Club…'}</p>;
  return <div className="app">
    <header className="topbar"><div className="brand"><span className="logo"><Command size={25}/></span><div><b>Entity <span>Intelligent Club</span></b><small>CUENCA TENIS & GOLF CLUB</small></div></div>
    <div className="top-actions"><button className="outline presentation" onClick={()=>step(guide<0?0:-1)}><Play size={14}/> Presentación</button><label className="app-picker"><Layers3 size={16}/><select aria-label="Cambiar aplicación" value={role} onChange={e=>changeRole(e.target.value)}>{Object.entries(roles).map(([id,label])=><option value={id} key={id}>{label}</option>)}</select><ChevronDown size={15}/></label><button className="icon bell" aria-label="Actividad" onClick={()=>setDialog('activity')}><Bell size={18}/></button></div></header>
    <aside className="sidebar"><span className="nav-label">ESPACIO DE TRABAJO</span>{shortcuts.map(([id,label,Icon])=><button className={role===id?'nav active':'nav'} onClick={()=>changeRole(id)} key={id}><Icon size={17}/>{label}</button>)}<div className="sidebar-bottom"><button className="nav" onClick={()=>setDialog('about')}><CircleHelp size={17}/> Acerca de la demo</button><small>POWERED BY ENTITY OS</small></div></aside>
    <main>
      <div className="breadcrumb">CTGC <ChevronRight size={13}/> {role==='ops'?'Operaciones':roles[role]}</div>
      <div className="page-heading"><div><h1>{role==='ops'?'Club Operations Center':roles[role]}</h1><p>{intros[role]}</p></div><span className="demo"><i/> Entorno de demostración</span></div>
      {guide>=0&&<div className="guide"><Play size={17}/><span><b>{guide+1} / {tour.length}</b> {tour[guide][1]}</span><button className="outline" onClick={()=>step(guide+1<tour.length?guide+1:-1)}>{guide+1<tour.length?'Continuar':'Finalizar'}</button><button className="icon" aria-label="Cerrar presentación" onClick={()=>step(-1)}><X size={16}/></button></div>}
      {role==='ops'&&<><nav className="tabs">{[['recinto','Vista del recinto'],['tareas','Tareas e incidencias']].map(([id,label])=><button key={id} className={opsTab===id?'selected':''} onClick={()=>setOpsTab(id)}>{label}</button>)}</nav>{opsTab==='recinto'?<Global {...{w,role,select,selected,run}} go={changeRole}/>:<TaskBoard {...{w,role,run}}/>}</>}
      {role==='member'&&<><div className="member-banner" style={{backgroundImage:'linear-gradient(90deg,#111a13e8,#111a1322),url('+import.meta.env.BASE_URL+'media/tennis.webp)'}}><div><small>CUENCA TENIS & GOLF CLUB</small><h2>Bienvenida, Isabel</h2><p>Consulta tus reservas y servicios del club.</p></div><small>Imagen referencial</small></div><nav className="tabs">{[['reservas','Reservas'],['carta','Gastronomía'],['familia','Carnet y familia'],['eventos','Eventos'],['3d','Recinto en 3D']].map(([id,label])=><button className={memberTab===id?'selected':''} key={id} onClick={()=>setMemberTab(id)}>{label}</button>)}</nav>{memberTab==='reservas'&&<Booking {...{w,run}}/>}{memberTab==='carta'&&<Food key={role} {...{w,role,run}}/>}{memberTab==='familia'&&<div className="work-grid"><Records w={w} type="member" title="Carnet digital" filter={e=>e.id==='m1'}/><Invite {...{w,run}}/><Records w={w} type="agreement" title="Convenios"/></div>}{memberTab==='eventos'&&<Records w={w} type="event" title="Eventos del club"/>}{memberTab==='3d'&&<Global {...{w,role,select,selected,run}} go={changeRole} spatialOnly/>}</>}
      {role==='sports'&&<Booking {...{w,run}}/>}
      {['food','waiter','kitchen','pos'].includes(role)&&<Food key={role} {...{w,role,run}}/>}
      {role==='security'&&<Security {...{w,run,selected,select}} go={changeRole}/>}
      {['manager','membership','finance','hr','purchase','events','cleaning','maintenance'].includes(role)&&<Management {...{w,role,run}}/>}
      <footer>Entity Intelligent Club <span>Modelo referencial · datos simulados</span></footer>
    </main>
    {toast&&<div role="status" className="toast">{toast}</div>}
    {dialog&&<div className="overlay" onClick={()=>setDialog('')}><section className="card dialog" role="dialog" aria-modal="true" aria-label={dialog==='about'?'Acerca de la demo':'Actividad'} onClick={e=>e.stopPropagation()}><header className="card-head"><h2>{dialog==='about'?'Acerca de la demo':'Actividad del Modelo del Mundo'}</h2><button className="icon" aria-label="Cerrar" onClick={()=>setDialog('')}><X size={18}/></button></header>
    {dialog==='about'?<div className="site-info"><p>El escenario se guarda en este navegador y se sincroniza entre pestañas. La geometría y los datos del complejo son referenciales.</p><button className="outline" onClick={()=>setDialog('reset')}>Restaurar escenario</button></div>:dialog==='reset'?<div className="site-info"><p>Se borrarán los cambios realizados en esta demostración.</p><button className="primary" onClick={()=>reset().then(v=>{setW(v);changeRole('ops');setDialog('');})}>Restaurar datos iniciales</button></div>:<Rows data={w.events.filter(e=>role!=='member'||e.role==='member').slice(0,12)} render={e=><div className="row-main"><b>{names[e.action]||e.action}</b><small>{e.name} · {dates.format(new Date(e.at))}</small></div>}/>}</section></div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
