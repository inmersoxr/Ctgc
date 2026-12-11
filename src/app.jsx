import React,{createContext,useContext,useEffect,useRef,useState,lazy,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity, ArrowDownRight, ArrowUpRight, Bell, Box, Building2, CalendarDays, Camera, ChevronRight, CircleHelp, ClipboardList, Clock3, Command, Flag, Home, LayoutGrid, Layers3, ListChecks, MapPin, Play, Radio, ShieldCheck, SlidersHorizontal, Users, Utensils, Wallet, Wrench, X} from 'lucide-react';
import {acceptedGolfGuests,blocked,dishAvailable,eventOutcome,isSocial,isSport,list,memberCard,money,operationalSchedule,participantsFor,reservationAlternatives,roles} from './world.mjs';
import {changes,read,reset,write} from './storage.mjs';
import {assignParticipant,chooseScenario,clearDemoKey,connected,guestTableId,hasDemoKey,inspectCore,inviteParticipant,listParticipants,openDemo,practice,readDemo,restorePractice,revokeParticipant,switchParticipant,writeDemo} from './shared-demo.mjs';
import AppMenu from './AppMenu.jsx';
import {familyFor} from './applications.mjs';
import {participantRoles} from './participant-roles.mjs';
import {assetProcedures} from './asset-procedures.mjs';
import {financialResults} from './financial-report.mjs';
import {menuCategories,menuRecommendation} from './restaurant-catalog.mjs';
import {QRCodeSVG} from 'qrcode.react';
import EntityDetails,{RelationshipList} from './EntityDetails.jsx';
import {canInspect} from './entityGraph.mjs';
import './style.css';
const EntityContext=createContext(()=>{});
const MemberContext=createContext('m1');
const Twin=lazy(()=>import('./Twin.jsx'));
const dates=new Intl.DateTimeFormat('es-EC',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Guayaquil'});
const names={reserve:'Reserva confirmada',cancel:'Reserva cancelada',reschedule:'Reserva reprogramada',order:'Pedido enviado',prepare:'Preparación iniciada',ready:'Plato listo',deliver:'Pedido entregado',pay:'Cuenta liquidada',task:'Tarea registrada',advance:'Tarea actualizada',observe:'Observación recibida',confirm:'Alerta confirmada',invite:'Invitación emitida',access:'Acceso registrado',purchase:'Compra registrada',receive:'Recepción registrada',event:'Evento programado',member:'Membresía creada'};
const profileNavigation={
  ops:[['Recinto',Box,'recinto'],['Tareas',ListChecks,'tareas']],
  member:[['Agenda',CalendarDays,'agenda'],['Reservas',Flag,'reservas'],['Carta',Utensils,'carta'],['Familia',Users,'familia']],
  manager:[['Organización',Building2,'Organización del club'],['Planificación',CalendarDays,'Planificación institucional'],['Presupuestos',Wallet,'Presupuestos'],['Documentos',ClipboardList,'Documentos y contratos'],['Auditoría',Activity,'Auditoría operativa']],
  membership:[['Socios',Users,'Socios y familias'],['Cuotas',Wallet,'Cuotas de membresía'],['Invitados',ClipboardList,'Invitaciones']],
  finance:[['Libro',Wallet,'Libro de movimientos'],['Cuentas',ClipboardList,'Cuentas por cobrar y pagar'],['Cierres',ListChecks,'Cierres']],
  hr:[['Equipo',Users,'Alta de personal'],['Turnos',CalendarDays,'Programación de turnos'],['Nómina',Wallet,'Nómina simulada'],['Tareas',ListChecks,'Coordinación del departamento']],
  food:[['Carta',Utensils,'Carta y recetas'],['Inventario',Box,'Inventario de cocina'],['Catering',Flag,'Catering por preparar']],
  waiter:[['Mesas',Utensils,'Comanda y mesas'],['Pedidos',ClipboardList,'Seguimiento de pedidos'],['Solicitudes',ListChecks,'Solicitudes de atención']],
  kitchen:[['Comandas',ClipboardList,'Pedidos de preparación']],
  pos:[['Cuentas',Wallet,'Cuentas y liquidaciones'],['Recibos',ClipboardList,'Recibos simulados']],
  purchase:[['Recepciones',ClipboardList,'Órdenes y recepción'],['Existencias',Box,'Existencias'],['Proveedores',Users,'Proveedores']],
  sports:[['Agenda',CalendarDays,'Agenda deportiva'],['Clases',Flag,'Clases y torneos'],['Golf',MapPin,'Salidas de golf']],
  events:[['Salones',Flag,'Salones y eventos'],['Agenda',CalendarDays,'Agenda de espacios sociales'],['Tareas',ListChecks,'Coordinación del departamento']],
  cleaning:[['Tareas',ListChecks,'Órdenes y tareas']],
  maintenance:[['Órdenes',Wrench,'Órdenes y tareas'],['Activos',Box,'Registro de activos']],
  security:[['Lugares',MapPin,'Seguridad por instalación'],['Cámaras',Camera,'Centro de videovigilancia'],['Accesos',ShieldCheck,'Validación de acceso']]
};
const nextTask={Pendiente:'Iniciar','En curso':'Enviar a inspección',Inspección:'Cerrar tras inspección'};
const firstDash=[
  ['Tenis exterior','Deportes','Disponible',CalendarDays],['Piscina temperada','Bienestar','Operativo',Activity],
  ['Hoyo 19','Gastronomía','En servicio',Utensils]
];
function Tag({children}) {
  return <span className={'tag '+(/Bloqueada|Afectada|Observada|Sin señal|Agotado/.test(children)?'amber':'')}><i/>{children}</span>;
}
function Card({title,icon:Icon,children,action,className=''}) {
  return <section className={'card '+className} data-section={title}><header className="card-head"><div>{Icon&&<Icon size={17}/>}<h2>{title}</h2></div>{action}</header>{children}</section>;
}
function Rows({data,empty='Todavía no hay registros.',render}) {
  return data.length?<div className="rows">{data.map(e=><div className="row" key={e.id}>{render(e)}</div>)}</div>:<p className="empty">{empty}</p>;
}
function Field({name,label,options,type='text',defaultValue,required=true,min,max,placeholder}) {
  return <label className="field">{label}{options?<select name={name} required={required} defaultValue={defaultValue}>{options.map(o=>Array.isArray(o)?<option value={o[0]} key={o[0]}>{o[1]}</option>:<option key={o}>{o}</option>)}</select>:<input name={name} type={type} defaultValue={defaultValue} required={required} min={min} max={max} placeholder={placeholder} maxLength={120}/>}</label>;
}
const opts=arr=>arr.map(e=>[e.id,e.name]);
const formData=e=>Object.fromEntries(new FormData(e.currentTarget));
const future=()=>new Date(Date.now()-5*3600000+86400000).toISOString().slice(0,16);
const ecuadorTime=s=>s+'-05:00';
const tableLink=id=>new URL('#mesa/'+encodeURIComponent(id),window.location.href).href;
const tableFromLocation=w=>{
  const id=location.hash.match(/^#mesa\/([a-zA-Z0-9-]+)$/)?.[1];
  return id&&w.entities[id]?.type==='table'?w.entities[id]:null;
};
function TableQr({tables}) {
  return <Card title="QR por mesa" icon={Utensils}>
    <div className="table-qr">{tables.map(t=><div key={t.id}>
      <QRCodeSVG value={tableLink(t.id)} size={98} marginSize={2} title={'QR de '+t.name}/>
      <a href={tableLink(t.id)} target="_blank" rel="noreferrer">{t.name} · Abrir carta</a>
    </div>)}</div>
  </Card>;
}
function Form({label,onSubmit,children}) {
  return <form className="form" onSubmit={e=>{e.preventDefault();onSubmit(formData(e), new FormData(e.currentTarget));}}>{children}<button className="primary">{label}<ArrowUpRight size={15}/></button></form>;
}
function Global({w,role,select,go,selected,run,participant,spatialOnly=false}) {
  const openEntity=useContext(EntityContext);
  const [layer,setLayer]=useState('Instalaciones');
  const [showLayers,setShowLayers]=useState(false);
  const [interior,setInterior]=useState('');
  const all=list(w,'site');
  const reservations=['reservation','tee','dining'].flatMap(type=>list(w,type));
  const current=w.entities[selected];
  const site=current?.site||current?.id;
  const profile=useContext(MemberContext);
  const related=reservations.filter(r=>r.site===site&&r.state!=='Cancelada'&&(role!=='member'||participantsFor(w,profile).some(person=>person.id===r.member)));
  const tasks=list(w,'task').filter(t=>t.site===site&&t.state!=='Cerrada');
  const observations=list(w,'observation').filter(o=>o.site===site);
  const occupancy=new Map();
  const parking=new Map();
  for(const o of list(w,'observation')){
    const readings=o.name==='Estacionamiento'?parking:occupancy;
    if(!['Estacionamiento','Ocupación','Conteo anónimo'].includes(o.name)||o.state==='Resuelta')continue;
    const status=o.state==='Confirmada'?'confirmed':'estimated';
    if(!readings.has(o.site))readings.set(o.site,{});
    const current=readings.get(o.site);
    if(!current[status]||o.at>=current[status].at)current[status]=o;
  }
  const siteReadings=(site==='parking'?parking:occupancy).get(site);
  const layers=['Instalaciones','Deportes','Gastronomía','Eventos','Reservas','Ocupación','Personal','Operaciones','Limpieza','Mantenimiento','Seguridad','Cámaras','Sensores','Activos','Infraestructura','Riego','Estacionamientos','Incidencias','Indicadores'].filter(x=>role!=='member'||['Instalaciones','Deportes','Gastronomía','Eventos','Reservas'].includes(x));
  const siteHas={
    Deportes:e=>['Deportes','Golf','Hípica'].includes(e.category),Reservas:e=>reservations.some(r=>r.site===e.id&&r.state!=='Cancelada'),
    Ocupación:e=>occupancy.has(e.id),Personal:e=>list(w,'task').some(t=>t.site===e.id&&t.assignee),
    Limpieza:e=>list(w,'task').some(t=>t.site===e.id&&t.department==='Limpieza'),Mantenimiento:e=>list(w,'task').some(t=>t.site===e.id&&t.department==='Mantenimiento'),
    Seguridad:e=>list(w,'camera').some(c=>c.site===e.id),Sensores:e=>list(w,'sensor').some(c=>c.site===e.id),Activos:e=>list(w,'asset').some(c=>c.site===e.id),
    Infraestructura:e=>['tecnica','bodega','admin'].includes(e.id),Riego:e=>e.id==='golf',Estacionamientos:e=>e.id==='parking',
    Incidencias:e=>blocked(w,e.id)||list(w,'observation').some(o=>o.site===e.id&&o.state!=='Resuelta'),
    Indicadores:e=>['tenis','hoyo','piscina','parking'].includes(e.id),Operaciones:e=>list(w,'task').some(t=>t.site===e.id&&t.state!=='Cerrada')
  };
  const visibleLayers=participant&&role==='ops'?layers.filter(layer=>!['Seguridad','Cámaras','Sensores'].includes(layer)):layers;
  const pins=layer==='Cámaras'?list(w,'camera'):layer==='Activos'?list(w,'asset'):layer==='Sensores'?list(w,'sensor'):layer==='Instalaciones'?all.filter(e=>participant||['tenis','golf','club','piscina','hipica','hoyo'].includes(e.id)):all.filter(e=>(siteHas[layer]??(e=>e.category===layer))(e));
  const count=all.filter(e=>!blocked(w,e.id)).length;
  const alerts=list(w,'observation').filter(o=>o.state!=='Resuelta').length;
  const entries=list(w,'entry').filter(e=>e.account!=='Tesorería').reduce((n,e)=>n+e.amount,0);
  const metrics=[['Instalaciones operativas',count+'/'+all.length,Building2,'Infraestructura'],['Reservas activas',reservations.filter(e=>e.state==='Confirmada').length,CalendarDays,'Agenda del club'],['Alertas abiertas',alerts,Radio,'Seguridad y operación'],['Balance simulado',money(entries),Wallet,'Contabilidad']];
  return <>
    {!spatialOnly&&<div className="metrics">{(participant?metrics.slice(0,3):metrics).map(([label,value,Icon,sub])=><article className="metric" key={label}><span className="metric-icon"><Icon size={17}/></span><span>{label}</span><strong>{value}</strong><small>{sub}</small></article>)}</div>}
    <div className="operations-grid">
      <Card className="twin-card" title="Gemelo digital" icon={Box} action={<div className="inline"><span className="live"><i/> 3D interactivo</span><button className="icon" title="Capas" onClick={()=>setShowLayers(v=>!v)}><SlidersHorizontal size={17}/></button></div>}>
        <Suspense fallback={<div className="scene"/>}><Twin selected={selected} interior={interior===site?interior:null} onSelect={id=>{if(w.entities[id]&&(role!=='member'||w.entities[id].type==='site'))select(id);}} markers={pins.map(e=>({...e,warning:blocked(w,e.id),heat:layer==='Ocupación'?occupancy.get(e.id)?.confirmed?.value:layer==='Estacionamientos'?parking.get(e.id)?.confirmed?.value:undefined}))}>
          <div className="scene-top"><span><MapPin size={13}/> Cuenca, Ecuador</span><span>Distribución referencial</span></div>
          {layer==='Ocupación'&&<span className="heat-legend">Mapa de calor · ocupación simulada confirmada</span>}{showLayers&&<label className="layer-select">Capas<select value={layers.includes(layer)?layer:'Instalaciones'} onChange={e=>setLayer(e.target.value)}>{visibleLayers.map(x=><option key={x}>{x}</option>)}</select></label>}
          <span className="scene-bottom">Arrastra para orbitar · desplaza para acercar</span>
        </Twin></Suspense>
        <div className="twin-footer"><span><i/> {connected?'Modelo del Mundo compartido':'Modelo del Mundo local'}</span><select aria-label="Enfocar instalación" value={site||''} onChange={e=>select(e.target.value)}><option value="">Seleccionar instalación</option>{all.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></div>
      </Card>
      <div className="side-stack">
        <Card title={current?'Ficha de instalación':'Estado del recinto'} icon={Activity} action={current?<button className="icon" aria-label="Cerrar ficha" onClick={()=>select('')}><X size={17}/></button>:<span className="subtle">{all.length} zonas</span>}>
          {current?<div className="site-info"><small>{current.category||current.type}</small><h3>{current.name}</h3><Tag>{blocked(w,site)?'Bloqueada':current.state||'Disponible'}</Tag><dl><dt>Aforo referencial</dt><dd>{w.entities[site]?.capacity??'—'}</dd><dt>Reservas</dt><dd>{related.length}</dd>{role!=='member'&&<><dt>Órdenes abiertas</dt><dd>{tasks.length}</dd><dt>Observaciones</dt><dd>{observations.length}</dd><dt>Ocupación estimada</dt><dd>{siteReadings?.estimated?.value??'—'}</dd><dt>Ocupación confirmada</dt><dd>{siteReadings?.confirmed?.value??'—'}</dd></>}</dl>
            <button className="outline" onClick={()=>openEntity(current.id)}>Ver ficha y relaciones</button>
            {related.length>0&&<ul className="site-records">{related.map(r=><li key={r.id}>{r.name} · {dates.format(r.start)} · {r.state}</li>)}</ul>}
            {role==='ops'&&tasks.length>0&&<ul className="site-records">{tasks.map(t=><li key={t.id}>{t.department} · {t.name} · {t.state}</li>)}</ul>}
            {['club','hoyo','salon','cocina'].includes(current.id)&&<button className="outline" onClick={()=>setInterior(interior===site?'':site)}>{interior===site?'Cerrar vista interior':'Ver interior'}</button>}{role==='ops'&&<><button className="outline" onClick={()=>run('task',{site,name:'Inspección solicitada desde 3D',blocking:false})}>Solicitar inspección</button>{list(w,'camera').filter(c=>c.site===site).map(c=><button className="link" key={c.id} onClick={()=>go('security',c.id)}><Camera size={14}/> {c.name}</button>)}</>}
          </div>:<Rows data={participant?all.slice(0,6).map(site=>({...site,state:'Disponible',Icon:MapPin})):firstDash.map(([name,category,state,Icon],index)=>({id:['tenis','piscina','hoyo'][index],name,category,state,Icon}))} render={e=><><span className="row-icon"><e.Icon size={16}/></span><button className="plain row-main" onClick={()=>select(e.id)}><b>{e.name}</b><small>{e.category}</small></button><Tag>{blocked(w,e.id)?'Bloqueada':e.state}</Tag></>}/>}
        </Card>
        {role!=='member'&&<Card title="Actividad reciente" icon={Clock3} action={<span className="subtle">En vivo</span>}><Rows data={w.events.slice(0,4)} empty="Las operaciones del escenario aparecerán aquí." render={e=><><span className="row-icon"><Activity size={15}/></span><div className="row-main"><b>{names[e.action]||e.name}</b><small>{e.name} · {roles[e.role]}</small></div></>}/></Card>}
      </div>
    </div>
  </>;
}
function Booking({w,run,area='sports',personal=false}) {
  const memberId=useContext(MemberContext);
  const [editing,setEditing]=useState(null);
  const social=area==='social';
  const includes=social?isSocial:isSport;
  const places=list(w,'site').filter(includes);
  const participants=personal?participantsFor(w,memberId):[];
  const memberScope=new Set(participants.map(e=>e.id));
  const formatInput=instant=>new Date(instant-5*3600000).toISOString().slice(0,16);
  return <div className="work-grid">
    <Card title={editing?'Reprogramar reserva':'Nueva reserva'} icon={CalendarDays}>
      <Form key={editing?.id||'new'} label={editing?'Guardar horario':'Confirmar reserva'} onSubmit={d=>run(editing?'reschedule':'reserve',{...d,id:editing?.id,start:ecuadorTime(d.start)}).then(ok=>ok&&setEditing(null))}>
        <Field name="site" label="Instalación" options={opts(places)} defaultValue={editing?.site}/>
        <Field name="label" label="Actividad" defaultValue={editing?.name} options={social?['Reunión social','Uso del espacio común']:['Reserva de socio','Clase de academia','Torneo']}/>
        <Field name="start" label="Horario · Ecuador" type="datetime-local" defaultValue={editing?formatInput(editing.start):future()}/>
        {personal&&!editing&&<Field name="participant" label="Participante" options={opts(participants)}/>}
        <Field name="guests" label="Personas" type="number" min={1} defaultValue={editing?.guests||1}/>
        <Field name="duration" label="Duración en minutos" type="number" min={1} defaultValue={editing?(editing.end-editing.start)/60000:60}/>
      </Form>
    </Card>
    <Card title={social?"Agenda de espacios sociales":"Agenda deportiva"} icon={CalendarDays}>
      <Rows data={list(w,'reservation').filter(e=>includes(w.entities[e.site])&&(!personal||memberScope.has(e.member??'m1')))} render={e=><><div className="row-main"><b>{w.entities[e.site].name}</b><small>{dates.format(e.start)} · {e.name}{e.member&&w.entities[e.member]?' · '+w.entities[e.member].name:''}</small></div><Tag>{e.state}</Tag>{e.state!=='Cancelada'&&!e.event&&!e.session&&<><button className="outline" onClick={()=>setEditing(e)}>Reprogramar</button><button className="link" onClick={()=>run('cancel',{id:e.id})}>Cancelar</button></>}</>}/>
      {!social&&<Rows data={list(w,'academy')} render={e=><div className="row-main"><b>{e.name}</b><small>{e.instructor} · {e.state}</small></div>}/>}
    </Card>
  </div>;
}
function SportsActivities({w,role,run}) {
  const memberId=useContext(MemberContext);
  return <div className="work-grid">
    {role==='sports'&&list(w,'staff').length>0&&<Card title="Programar clase o torneo" icon={Flag}><Form label="Programar actividad" onSubmit={d=>run('schedule',{...d,start:ecuadorTime(d.start)})}>
      <Field name="name" label="Nombre de la actividad"/>
      <Field name="kind" label="Tipo" options={['Clase','Torneo']}/>
      <Field name="site" label="Sede deportiva" options={opts(list(w,'site').filter(isSport))}/>
      <Field name="staff" label="Instructor" options={opts(list(w,'staff'))}/>
      <Field name="start" label="Inicio de actividad" type="datetime-local" defaultValue={future()}/>
      <Field name="duration" label="Duración" type="number" min={1} defaultValue={60}/>
      <Field name="guests" label="Cupos" type="number" min={1} defaultValue={4}/>
    </Form></Card>}
    {role==='sports'&&<Card title="Asistencia deportiva" icon={Users}>
      <Rows data={list(w,'enrollment')} render={enrollment=><>
        <div className="row-main"><b>{w.entities[enrollment.member]?.name??enrollment.name}</b>
          <small>{w.entities[enrollment.session]?.name} · {enrollment.attendance??'Asistencia pendiente'}</small></div>
        {['Asistió','No asistió'].map(status=><button key={status} className="outline"
          disabled={enrollment.attendance===status} onClick={()=>run('attend',{id:enrollment.id,status})}>{status}</button>)}
      </>}/>
    </Card>}
    <Records w={w} type="session" title="Clases y torneos" actions={e=><>
      <small>{dates.format(e.start)} · {w.entities[e.staff]?.name} · {e.enrolledCount??list(w,'enrollment').filter(a=>a.session===e.id).length}/{e.capacity} inscritos</small>
      {role==='member'&&<Form label="Inscribir participante" onSubmit={d=>run('enroll',{...d,id:e.id})}><Field name="participant" label="Participante" options={opts(participantsFor(w,memberId))}/></Form>}
    </>}/>
  </div>;
}
function FamilyAgenda({w,run,onDining}) {
  const [editing,setEditing]=useState(null);
  const [affectedId,setAffectedId]=useState(null);
  const memberId=useContext(MemberContext);
  const participants=participantsFor(w,memberId);
  const scope=new Set(participants.map(e=>e.id));
  const invitations=list(w,'teeInvite').filter(e=>e.member===memberId);
  const accepted=new Set(invitations.filter(e=>e.state==='Aceptada').map(e=>e.tee));
  const agenda=['reservation','tee','dining'].flatMap(type=>list(w,type)).filter(e=>scope.has(e.member??(e.type==='reservation'&&!e.session&&!e.event?'m1':null))||e.participants?.some(id=>scope.has(id))||accepted.has(e.id));
  agenda.push(...list(w,'enrollment').filter(e=>scope.has(e.member)).map(e=>{
    const session=w.entities[e.session];
    return {...e,start:session.start,end:session.end};
  }));
  agenda.sort((a,b)=>a.start-b.start);
  const restaurants=list(w,'site').filter(e=>list(w,'table').some(t=>t.site===e.id));
  return <div className="work-grid">
    <Card title="Agenda personal y familiar" icon={CalendarDays}>
      <Rows data={agenda} render={e=><>
        <div className="row-main"><b>{e.name} · {w.entities[e.site]?.name}</b><small>{dates.format(e.start)} · {w.entities[e.member??memberId]?.name??'Socio'}{e.table?' · '+w.entities[e.table]?.name:''}{e.attendance?' · '+e.attendance:''}</small></div>
        <Tag>{e.state}</Tag>
        {['tee','dining'].includes(e.type)&&e.member===memberId&&['Confirmada','Afectada'].includes(e.state)&&<button className="outline" onClick={()=>run('cancelAgenda',{id:e.id})}>Cancelar reserva</button>}
        {e.type==='dining'&&e.member===memberId&&['Confirmada','Afectada'].includes(e.state)&&
          <button className="outline" onClick={()=>setEditing(e.id)}>Cambiar horario de mesa</button>}
        {e.type==='dining'&&e.member===memberId&&e.state==='Confirmada'&&<button className="primary" onClick={()=>run('checkInDining',{id:e.id})}>Confirmar llegada</button>}
        {e.type==='dining'&&e.member===memberId&&['Confirmada','Llegó'].includes(e.state)&&<button className="primary" onClick={()=>onDining(e)}>Abrir mi carta</button>}
      </>}/>
    </Card>
    <Records w={w} type="notice" title="Avisos de tu agenda" filter={e=>scope.has(e.member)} actions={notice=>{
      const reservation=w.entities[notice.source];
      return notice.name==='Reserva afectada por una intervención'&&reservation?.type==='reservation'&&
        reservation.state==='Afectada'&&!reservation.event&&!reservation.session&&
        <button className="outline" onClick={()=>setAffectedId(reservation.id)}>Ver alternativas</button>;
    }}/>
    {w.entities[affectedId]?.state==='Afectada'&&<ReservationAlternatives w={w} reservation={w.entities[affectedId]}
      close={()=>setAffectedId(null)} run={run}/>}
    <Card title="Salida de golf" icon={Flag}>
      <Form label="Reservar salida" onSubmit={(d,fields)=>run('tee',{start:ecuadorTime(d.start),invited:fields.getAll('tee-invite')})}>
        <Field name="start" label="Hora de salida" type="datetime-local" defaultValue={future().slice(0,11)+'11:00'}/>
        <fieldset className="agenda-invites"><legend>Invitar a otros socios</legend>{list(w,'member').filter(e=>e.id!==memberId).map(e=><label key={e.id}><input type="checkbox" name="tee-invite" value={e.id}/> {e.name}</label>)}</fieldset>
      </Form>
      <Rows data={invitations} render={e=><><div className="row-main"><b>Salida de golf · {w.entities[e.bookedBy]?.name}</b><small>{dates.format(e.start)}</small></div><Tag>{e.state}</Tag>{e.state==='Pendiente'&&['Aceptada','Rechazada'].map(state=><button className="outline" key={state} onClick={()=>run('teeReply',{id:e.id,state})}>{state==='Aceptada'?'Aceptar':'Rechazar'}</button>)}</>}/>
    </Card>
    <Card title={editing?'Cambiar horario de mesa':'Reservar desayuno, almuerzo o cena'} icon={Utensils}>
      <DiningForm key={editing??'new'} {...{w,run,restaurants,participants,memberId}}
        reservation={w.entities[editing]} close={()=>setEditing(null)}/>
    </Card>
  </div>;
}

function ReservationAlternatives({w,reservation,close,run}) {
  const options=(reservation.alternatives??reservationAlternatives(w,reservation)).map(option=>({
    ...option,id:option.site+'-'+option.start
  }));
  return <Card title="Alternativas para la reserva" icon={CalendarDays}
    action={<button className="icon" aria-label="Cerrar alternativas" onClick={close}><X size={17}/></button>}>
    <Rows data={options} empty="No hay una instalación equivalente disponible en el horario cercano." render={option=><>
      <div className="row-main"><b>{w.entities[option.site]?.name}</b><small>{dates.format(option.start)} · {option.duration} min</small></div>
      <button className="outline" onClick={()=>run('reschedule',{
        id:reservation.id,affectedSite:reservation.site,site:option.site,start:new Date(option.start).toISOString(),
        duration:option.duration,guests:reservation.guests??1
      }).then(done=>{if(done)close();})}>Cambiar reserva</button>
    </>}/>
  </Card>;
}

function DiningForm({w,run,restaurants,participants,memberId,reservation,close}) {
  const [tee,setTee]=useState(reservation?.tee??'');
  const golfGroups=list(w,'tee').filter(group=>group.member===memberId&&group.state==='Confirmada'&&acceptedGolfGuests(w,group.id).length);
  const familiar=new Set(participants.map(person=>person.id));
  const golfGuests=acceptedGolfGuests(w,tee).filter(id=>!familiar.has(id)).map(id=>w.entities[id]);
  const date=reservation?new Date(reservation.start-5*3600000).toISOString().slice(0,16):future().slice(0,11)+'13:00';
  return <Form label={reservation?'Guardar nuevo horario':'Reservar mesa'} onSubmit={(data,fields)=>{
    run(reservation?'rescheduleDining':'dining',{...data,id:reservation?.id,start:ecuadorTime(data.start),
      tee,participants:fields.getAll('dining-guest')}).then(done=>{if(done&&reservation)close();});
  }}>
    {reservation?<button type="button" className="link" onClick={close}>Cancelar edición</button>:
      <Field name="site" label="Restaurante" options={opts(restaurants)}/>}
    <Field name="start" label="Hora de servicio" type="datetime-local" defaultValue={date}/>
    <Field name="duration" label="Duración en minutos" type="number" min={1} defaultValue={reservation?(reservation.end-reservation.start)/60000:90}/>
    <Field name="guests" label="Comensales" type="number" min={1} defaultValue={reservation?.guests??3}/>
    {participants.length>1&&<fieldset className="agenda-invites"><legend>Familia en la reserva</legend>
      {participants.filter(person=>person.id!==memberId).map(person=><label key={person.id}>
        <input type="checkbox" name="dining-guest" value={person.id} defaultChecked={reservation?.participants?.includes(person.id)}/> {person.name}
      </label>)}
    </fieldset>}
    {(golfGroups.length>0||tee)&&<label>Comida después de golf<select value={tee} onChange={event=>setTee(event.target.value)}>
      <option value="">Sin grupo de golf</option>
      {tee&&!golfGroups.some(group=>group.id===tee)&&<option value={tee} disabled>Salida anterior no disponible</option>}
      {golfGroups.map(group=><option key={group.id} value={group.id}>{dates.format(group.start)}</option>)}
    </select></label>}
    {golfGuests.length>0&&<fieldset key={tee} className="agenda-invites"><legend>Socios de la salida</legend>
      {golfGuests.map(person=><label key={person.id}>
        <input type="checkbox" name="dining-guest" value={person.id} defaultChecked={reservation?.participants?.includes(person.id)}/> {person.name}
      </label>)}
    </fieldset>}
  </Form>;
}

function Food({w,role,run,tableContext=null,tableSession=null,dining=null}) {
  const memberId=useContext(MemberContext);
  const [previewDish,setPreviewDish]=useState(null);
  const [story,setStory]=useState(false), [category,setCategory]=useState('');
  const [vegetarian,setVegetarian]=useState(false), [want,setWant]=useState('Fuertes');
  const restaurants=list(w,'site').filter(site=>site.category==='Gastronomía');
  const [site,setSite]=useState(tableContext?.site||dining?.site||restaurants[0]?.id||''),[cart,setCart]=useState({}),[note,setNote]=useState(''),[sound,setSound]=useState(false),[station,setStation]=useState('');
  const orders=list(w,'order').filter(e=>e.site===site&&(role!=='member'||(tableContext?e.table===tableContext.id&&e.tableSession===tableSession:e.member===memberId)));
  const dishes=list(w,'dish').filter(e=>e.site===site);
  const tables=list(w,'table').filter(e=>e.site===site&&(!tableContext||e.id===tableContext.id)&&(!dining||e.id===dining.table));
  const [audio] = useState(()=>({context:null}));
  useEffect(()=>()=>{audio.context?.close();},[audio]);
  useEffect(()=>{
    if(!sound||role!=='kitchen'||w.events[0]?.action!=='order'||(w.entities[w.events[0].subject]?.site!==site||w.entities[w.events[0].subject]?.state!=='En cocina'))return;
    const c=audio.context;
    if(!c)return;
    const o=c.createOscillator(),g=c.createGain();
    o.frequency.value=680;g.gain.value=.05;o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+.2);
  },[w.revision]);
  const choosePreview=async(d)=>{
    setPreviewDish(d);
    if(role==='member')await run('previewDish',{id:d.id},{quiet:true});
  };
  const shown=category?dishes.filter(dish=>dish.category===category):dishes;
  const recommended=menuRecommendation(dishes,dish=>dishAvailable(w,dish),want,vegetarian);
  const addDish=dish=>setCart(previous=>({...previous,[dish.id]:(previous[dish.id]||0)+1}));
  return <><div className="toolbar">{tableContext?<><strong>{w.entities[site]?.name} · {tableContext.name}</strong><span className="tag">Mesa identificada por QR</span></>:dining?<strong>{w.entities[site]?.name} · {w.entities[dining.table]?.name}</strong>:<label>Establecimiento <select value={site} onChange={e=>{setSite(e.target.value);setCart({});setStation('');setCategory('');}}>{restaurants.map(restaurant=><option key={restaurant.id} value={restaurant.id}>{restaurant.name}</option>)}</select></label>}{role==='kitchen'&&<><label>Estación <select value={station} onChange={e=>setStation(e.target.value)}><option value="">Todas</option>{[...new Set(dishes.map(d=>d.station))].map(x=><option key={x}>{x}</option>)}</select></label><button className="outline" onClick={()=>{if(!sound){audio.context??=new AudioContext();audio.context.resume();}setSound(!sound);}}>{sound?'Silenciar alertas':'Activar sonido'}</button></>}</div>
    {role==='member'&&<Card title="Asistente de carta" icon={Utensils}>
      <div className="menu-controls">
        <label className="field">Qué te apetece<select value={want} onChange={event=>setWant(event.target.value)}>
          {menuCategories.map(name=><option key={name}>{name}</option>)}
        </select></label>
        <label><input type="checkbox" checked={vegetarian} onChange={event=>setVegetarian(event.target.checked)}/> Vegetariano</label>
        {recommended?<button className="outline" onClick={()=>choosePreview(recommended)}>Ver sugerencia · {recommended.name}</button>
          :<span>No hay una opción disponible para esas preferencias.</span>}
      </div>
    </Card>}
    {(role==='member'||role==='waiter'||role==='food')&&<div className="work-grid">
      <Card title={role==='food'?'Carta y recetas':'Carta digital'} icon={Utensils}
        action={role==='member'&&shown.length>0&&<button className="outline" onClick={()=>setStory(true)}>Carta visual</button>}>
        <label className="field menu-category">Categoría de la carta<select value={category} onChange={event=>setCategory(event.target.value)}>
          <option value="">Todas</option>{menuCategories.map(name=><option key={name}>{name}</option>)}
        </select></label>
        <div className="menu">{shown.map(d=><article key={d.id}><div className="dish-art"><img loading="lazy" src={dishImage(d)} alt={d.name+' · imagen referencial'}/></div><small>{d.category??d.station} · Imagen referencial</small><h3>{d.name}</h3>{d.description&&<p>{d.description}</p>}<p>{Object.keys(d.recipe).map(id=>w.entities[id].name).join(' · ')}</p><strong>{money(d.price)}</strong>
      {role==='food'?<><small>{d.views||0} vistas · {list(w,'order').flatMap(o=>o.lines).filter(l=>l.dish===d.id).reduce((n,l)=>n+l.qty,0)} porciones pedidas</small><button className="outline" onClick={()=>run('pauseDish',{id:d.id})}>{d.paused?'Reactivar plato':'Pausar plato'}</button><Form label="Guardar precio"  onSubmit={data=>run('menu',{...data,id:d.id})}><Field name="price" label="Precio en centavos" type="number" min={1} defaultValue={d.price}/></Form></>:<><button className="link" onClick={()=>choosePreview(d)}>Ver sobre la mesa</button><button className="outline" disabled={!dishAvailable(w,d)} onClick={()=>addDish(d)}>{dishAvailable(w,d)?'Agregar al pedido':d.paused?'En pausa':'Agotado'}</button></>}</article>)}</div>{shown.length===0&&<p className="empty">No hay platos en esta categoría.</p>}</Card>
      {role==='food'?<Records w={w} type="stock" title="Inventario de cocina"/>:<Card title={role==='waiter'?'Comanda y mesas':'Mi pedido'} icon={ClipboardList}>
        <div className="cart">{Object.entries(cart).map(([id,n])=><div className="row" key={id}><b className="row-main">{n} × {w.entities[id].name}</b><button className="link" onClick={()=>setCart(Object.fromEntries(Object.entries({...cart,[id]:n-1}).filter(([,q])=>q>0)))}>Quitar</button></div>)}</div>
        <Form label="Enviar a cocina" onSubmit={d=>run('order',{table:d.table,member:d.member,dining:dining?.id,lines:Object.entries(cart).map(([id,qty])=>({id,qty,note}))}).then(ok=>{if(ok){setCart({});setNote('');}})}>
          <Field name="table" label="Mesa" options={opts(tables)}/>{role==='waiter'&&<Field name="member" label="Cuenta del socio" required={false} options={[['','Sin cargo a socio'],...opts(list(w,'member'))]}/>}<label className="field">Personalización<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Sin sal, alergias…" maxLength={120}/></label>
        </Form>
        {role==='member'&&<Form label="Solicitar atención" onSubmit={d=>run('service',d)}><Field name="table" label="Mesa de la solicitud" options={opts(tables)}/><Field name="name" label="Tipo de atención" options={['Solicitar mesero','Solicitar cuenta','Solicitar agua']}/></Form>}
        {role==='waiter'&&<div className="table-plan">{tables.map(t=><button className="outline" key={t.id} disabled={t.state!=='Libre'} onClick={()=>run('table',{id:t.id,guests:2})}>{t.name} · {t.state}</button>)}</div>}
      </Card>}
    </div>}
    {['waiter','food'].includes(role)&&<><Records w={w} type="dining" title="Reservas de mesa" filter={e=>e.site===site} actions={e=>role==='waiter'&&e.state==='Confirmada'&&<button className="outline" onClick={()=>run('checkInDining',{id:e.id})}>Confirmar llegada</button>}/><TableQr tables={tables}/></>}
    <Card title={role==='kitchen'?'Pedidos de preparación':role==='pos'?'Cuentas y liquidaciones':'Seguimiento de pedidos'} icon={ListChecks} action={role==='pos'&&<button className="outline" onClick={()=>run('close',{site})}>Cerrar caja</button>}>
      {role==='kitchen'&&<Rows data={orders.filter(o=>o.state==='Programado')} render={o=><><span className="row-main"><b>{o.name} · Programado</b><small>Servicio {dates.format(o.serviceAt)}</small></span><button className="outline" onClick={()=>run('releaseOrder',{id:o.id})}>Liberar preparación</button></>}/>}
      <div className="tickets">{orders.filter(o=>role!=='kitchen'||(o.state==='En cocina'&&o.lines.some(l=>!station||l.station===station))).map(o=><article key={o.id}><header><h3>{o.name}</h3><Tag>{o.state}</Tag></header><small>{(w.entities[o.table]?.name||w.entities[o.event]?.name)} · {dates.format(new Date(o.at))}</small>
      {o.lines.filter(l=>!station||l.station===station).map(l=><div className="ticket-line" key={l.id}><b>{l.qty} × {l.name}</b><small>{l.station} · {l.state}{l.note?' · '+l.note:''}</small>{role==='waiter'&&l.state==='Pendiente'&&<Form label="Modificar comanda" onSubmit={d=>run('modify',{...d,id:o.id,line:l.id})}><Field name="qty" label="Cantidad" type="number" min={1} defaultValue={l.qty}/><Field name="note" label="Observaciones" required={false} defaultValue={l.note}/></Form>}{role==='kitchen'&&l.state!=='Listo'&&<button className="outline" onClick={()=>run(l.state==='Pendiente'?'prepare':'ready',{id:o.id,line:l.id})}>{l.state==='Pendiente'?'Iniciar':'Marcar listo'}</button>}</div>)}
      {role==='waiter'&&o.state==='Listo'&&<button className="primary" onClick={()=>run('deliver',{id:o.id})}>Confirmar entrega</button>}
      {role==='member'&&o.state==='Entregado'&&!o.paymentRequest&&<Form label="Pedir la cuenta" onSubmit={d=>run('requestBill',{...d,id:o.id})}><Field name="method" label="Método solicitado" options={['Mercado Pago simulado','Efectivo',...(!tableContext?['Membresía']:[])]}/></Form>}
      {o.paymentRequest&&<small>Cuenta solicitada · {o.paymentRequest}</small>}
      {role==='member'&&o.state==='Entregado'&&o.paymentRequest==='Mercado Pago simulado'&&<button className="primary" onClick={()=>run('tablePay',{id:o.id,method:o.paymentRequest})}>Simular pago desde la mesa</button>}
      {role==='member'&&o.state==='Liquidado'&&(!list(w,'review').some(r=>r.order===o.id)?<Form label="Enviar reseña" onSubmit={d=>run('review',{...d,id:o.id})}><Field name="rating" label="Puntuación" options={['5','4','3','2','1']}/><Field name="comment" label="Comentario" required={false}/></Form>:<div><small>Reseña guardada.</small>{list(w,'review').find(r=>r.order===o.id)?.rating>=4&&<a className="link" href="https://www.google.com/maps/search/?api=1&query=Cuenca+Tenis+%26+Golf+Club" target="_blank" rel="noreferrer">Buscar el club en Google</a>}</div>)}
      {role==='pos'&&!o.event&&o.state==='Entregado'&&<Settlement order={o} run={run}/>}
      </article>)}</div>
      {!orders.length&&<p className="empty">Aún no hay pedidos en este establecimiento.</p>}
    </Card>{story&&<MenuStory dishes={shown} available={dish=>dishAvailable(w,dish)} close={()=>setStory(false)}
      onPreview={dish=>{setStory(false);choosePreview(dish);}} add={dish=>{addDish(dish);setStory(false);}}/>}
    {previewDish&&<DishPreview dish={previewDish} close={()=>setPreviewDish(null)}/>}{role==='waiter'&&<Records w={w} type="service" title="Solicitudes de atención" filter={e=>e.site===site} actions={e=>e.state==='Pendiente'&&<button className="outline" onClick={()=>run('serve',{id:e.id})}>Marcar atendida</button>}/>}{role==='pos'&&<Records w={w} type="receipt" title="Recibos simulados" filter={e=>w.entities[e.order]?.site===site}/>}{role==='food'&&<><Records w={w} type="event" title="Catering por preparar" filter={e=>w.entities[e.dish]?.site===site} actions={e=>!list(w,'order').some(o=>o.event===e.id)&&<button className="outline" onClick={()=>run('catering',{id:e.id})}>Enviar catering a cocina</button>}/><Records w={w} type="review" title="Reseñas de este local" filter={e=>e.site===site}/><DepartmentTasks w={w} run={run} department="Gastronomía"/></>}
  </>;
}
function Settlement({order,run}) {
  const [split,setSplit]=useState(false);
  const methods=[...(order.member?['Membresía']:[]),'Tarjeta simulada','Mercado Pago simulado','Efectivo'];
  return <Form label={'Liquidar '+money(order.total)} onSubmit={data=>run('pay',{...data,id:order.id,parts:split?2:1})}>
    <Field name="method" label={split?'Forma de pago de la primera parte':'Forma de pago'} options={methods} defaultValue={order.paymentRequest}/>
    <Field name="discount" label="Descuento (%)" type="number" min={0} max={10} defaultValue={0}/>
    <label><input type="checkbox" checked={split} onChange={event=>setSplit(event.target.checked)}/> Dividir cuenta</label>
    {split&&<>
      <Field name="firstAmount" label="Primera parte (centavos)" type="number" min={1} required={false} placeholder="Mitad del total"/>
      <Field name="secondMethod" label="Forma de pago de la segunda parte" options={methods}/>
    </>}
  </Form>;
}
function dishImage(dish) {
  return import.meta.env.BASE_URL+'media/'+(dish.image??(dish.id==='steak'?'steak.webp':'fruit.webp'));
}
function MenuStory({dishes,available,close,onPreview,add}) {
  return <div className="overlay" onClick={close}><section className="card dialog menu-story" role="dialog"
    aria-modal="true" aria-label="Carta visual" onClick={event=>event.stopPropagation()}>
    <header className="card-head"><h2>Carta visual</h2><button className="icon" aria-label="Cerrar carta visual" onClick={close}><X size={18}/></button></header>
    <div className="menu-reel" tabIndex={0} aria-label="Platos de la carta">
      {dishes.map(dish=><article key={dish.id}>
        <img loading="lazy" src={dishImage(dish)} alt={dish.name+' · imagen referencial'}/>
        <div><h3>{dish.name}</h3><p>{dish.description}</p><b>{money(dish.price)}</b></div>
        <div className="menu-controls">
          <button className="outline" onClick={()=>onPreview(dish)}>Ver sobre la mesa</button>
          <button className="primary" disabled={!available(dish)} onClick={()=>add(dish)}>{available(dish)?'Agregar al pedido':'No disponible'}</button>
        </div>
      </article>)}
    </div>
  </section></div>;
}
function DishPreview({dish,close}) {
  const video=useRef(null), stream=useRef(null), open=useRef(true);
  const [camera,setCamera]=useState(false), [loading,setLoading]=useState(false), [error,setError]=useState('');
  const [position,setPosition]=useState({x:50,y:55});
  useEffect(()=>{
    open.current=true;
    return ()=>{open.current=false;stream.current?.getTracks().forEach(track=>track.stop());};
  },[]);
  useEffect(()=>{
    if(camera&&video.current)video.current.srcObject=stream.current;
  },[camera]);
  async function toggleCamera(){
    if(camera){
      stream.current?.getTracks().forEach(track=>track.stop());
      stream.current=null;
      setCamera(false);
      return;
    }
    setError('');
    if(!navigator.mediaDevices?.getUserMedia){setError('La cámara no está disponible en este navegador.');return;}
    setLoading(true);
    try{
      const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(!open.current){next.getTracks().forEach(track=>track.stop());return;}
      stream.current=next;
      setCamera(true);
    }catch{
      if(open.current)setError('No se pudo abrir la cámara. Puedes seguir usando la vista ilustrativa.');
    }finally{
      if(open.current)setLoading(false);
    }
  }
  return <div className="overlay" onClick={close}><section className="card dialog" role="dialog" aria-modal="true" aria-label={dish.name} onClick={event=>event.stopPropagation()}>
    <header className="card-head"><h2>{dish.name}</h2><button className="icon" aria-label="Cerrar vista de plato" onClick={close}><X size={18}/></button></header>
    {camera?<div className="dish-camera" onPointerUp={event=>{
      const bounds=event.currentTarget.getBoundingClientRect();
      const clamp=value=>Math.max(22,Math.min(78,value));
      setPosition({x:clamp((event.clientX-bounds.left)*100/bounds.width),y:clamp((event.clientY-bounds.top)*100/bounds.height)});
    }}><video ref={video} autoPlay muted playsInline/><img src={dishImage(dish)} alt={dish.name}
      style={{left:position.x+'%',top:position.y+'%'}}/></div>:<div className="dish-table"><img src={dishImage(dish)} alt={dish.name}/></div>}
    <div className="menu-controls"><button className="outline" onClick={toggleCamera} disabled={loading}>{camera?'Cerrar cámara':'Ver con mi cámara'}</button>
    <span>{camera?'Toca para ubicar el plato en la imagen.':'Vista ilustrativa del plato.'} · {money(dish.price)}</span></div>
    {error&&<p role="status" className="empty">{error}</p>}
  </section></div>;
}
function Records({w,type,title,actions,filter=()=>true,extra}) {
  const openEntity=useContext(EntityContext);
  const arr=list(w,type).filter(filter);
  return <Card title={title} icon={ClipboardList} action={extra}><Rows data={arr} render={e=><><div className="row-main"><button className="plain entity-name" onClick={()=>openEntity(e.id)}><b>{e.name}</b></button><small>{[e.site&&w.entities[e.site]?.name,e.type==='stock'&&!e.site&&'Bodega central',e.position,e.department,e.family,e.category,e.shift,e.code,e.type==='member'&&memberCard(e.id),e.method,e.payments?.length>1&&e.payments.map(payment=>payment.method+' '+money(payment.amount)).join(' + '),e.account,e.settled&&'Liquidado',e.assignee&&w.entities[e.assignee]?.name,e.procedure,e.inspection,e.result,e.note,e.kind,e.rating&&e.rating+'/5',e.comment,e.budget&&w.entities[e.budget]?.name,e.contract,e.catering,e.qty!=null&&e.qty+' '+(e.unit||'unidades'),e.amount!=null&&money(e.amount),e.balance!=null&&'Saldo '+money(e.balance),Number.isFinite(e.start)&&dates.format(e.start),e.guests&&e.guests+' personas'].filter(Boolean).join(' · ')}</small></div>{e.state&&<Tag>{e.state}</Tag>}{actions?.(e)}</>}/></Card>;
}
function DepartmentTasks({w,run,department}) {
  return <Records w={w} type="task" title="Coordinación del departamento" filter={e=>e.department===department} actions={e=>nextTask[e.state]&&<>
    {department==='Recursos humanos'&&e.event&&<Form label="Asignar al evento" onSubmit={d=>run('assign',{...d,id:e.id})}><Field name="staff" label="Empleado" options={opts(list(w,'staff'))}/></Form>}
    <button className="outline" onClick={()=>run('advance',{id:e.id})}>{nextTask[e.state]}</button>
  </>}/>;
}
function AssetCare({w,run}) {
  const assets=list(w,'asset');
  const [selected,select]=useState('');
  const asset=w.entities[selected]??assets[0];
  if(!asset)return null;
  return <Card title="Revisión y cuidado de activos" icon={Wrench}>
    <label className="field">Activo para revisar<select value={asset.id} onChange={event=>select(event.target.value)}>
      {assets.map(item=><option key={item.id} value={item.id}>{item.name} · {item.category}</option>)}
    </select></label>
    <Form key={asset.id} label="Registrar revisión" onSubmit={data=>run('serviceAsset',{...data,id:asset.id})}>
      <Field name="procedure" label="Procedimiento del activo" options={assetProcedures(asset)}/>
      <Field name="result" label="Resultado de revisión" options={['Conforme','Requiere revisión']}/>
      <Field name="note" label="Medición o nota" required={false}/>
      <label className="check"><input type="checkbox" name="blocking"/> Bloquear si requiere revisión</label>
    </Form>
    <Records w={w} type="assetLog" title="Historial de revisión" filter={entry=>entry.asset===asset.id}/>
  </Card>;
}
function TaskBoard({w,role,run,participant}) {
  const department={maintenance:'Mantenimiento',cleaning:'Limpieza',security:'Seguridad'}[role];
  return <div className="work-grid">
    {role!=='security'&&<Card title={role==='maintenance'?'Nueva orden de trabajo':'Asignar tarea'} icon={Wrench}><Form label="Crear tarea" onSubmit={d=>run('task',d)}>
      <Field name="name" label="Descripción"/><Field name="site" label="Instalación" options={opts(list(w,'site'))}/><Field name="assignee" label="Responsable" required={!participant} options={[...(participant?[['','Sin asignar']]:[]),...opts(list(w,'staff'))]}/>{role==='maintenance'&&<Field name="asset" label="Activo" required={false} options={[[ '', 'Instalación general' ],...opts(list(w,'asset'))]}/>}
      {role==='cleaning'&&<Field name="procedure" label="Procedimiento" options={['Limpieza rutinaria','Desinfección','Limpieza tras evento']}/>}<label className="check"><input type="checkbox" name="blocking"/> Bloquear disponibilidad</label>
    </Form></Card>}
    <Records w={w} type="task" title="Órdenes y tareas" filter={e=>!department||e.department===department} actions={e=>nextTask[e.state]&&<button className="outline" onClick={()=>run('advance',{id:e.id})}>{nextTask[e.state]}</button>}/>
    {role==='maintenance'&&<><AssetCare {...{w,run}}/><Records w={w} type="asset" title="Registro de activos"/></>}
  </div>;
}
function Security({w,run,selected,select,go,participant}) {
  const openEntity=useContext(EntityContext);
  const [site,setSite]=useState(w.entities[selected]?.site||(w.entities.entrada?'entrada':list(w,'site')[0]?.id));
  const cameras=list(w,'camera');
  return <>
  <Card title="Seguridad por instalación" icon={ShieldCheck} action={<button className="outline" onClick={()=>openEntity(site)}>Abrir ficha del lugar</button>}>
    <div className="security-location">
      <label className="field">Elegir instalación<select value={site} onChange={e=>setSite(e.target.value)}>{list(w,'site').map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
      <RelationshipList w={w} id={site} role="security" onOpen={openEntity}/>
    </div>
  </Card>
  <Card title="Centro de videovigilancia"  icon={Camera} action={<span className="live"><i/> CCTV simulado</span>}>
    <div className="camera-wall">{cameras.map(e=><article key={e.id} className={selected===e.id?'selected-camera':''}><div className="camera-feed"><video muted loop playsInline controls preload="metadata" src={import.meta.env.BASE_URL+'media/'+e.stream+'.webm'}/><span>● SIMULACIÓN</span></div><button className="plain entity-name" onClick={()=>openEntity(e.id)}><b>{e.name}</b></button><small>{e.state} · {e.coverage}</small>{!participant&&<button className="link" onClick={()=>{select(e.id);go('ops',e.id);}}><MapPin size={14}/> Localizar en 3D</button>}</article>)}</div>
  </Card><div className="work-grid"><Card title="Percepción y telemetría" icon={Radio}><Form label="Emitir observación" onSubmit={d=>run('observe',d)}>
    <Field name="camera" label="Fuente" options={opts([...cameras,...list(w,'sensor')])} defaultValue={selected}/><Field name="kind" label="Medición" options={['Conteo anónimo','Ocupación','Flujo agregado','Congestión','Estacionamiento','Temperatura','Incidencia','Fuera de servicio']}/><Field name="value" label="Lectura simulada" type="number" min={1} defaultValue={12}/>
  </Form></Card><Card title="Observaciones" icon={Activity}><Rows data={list(w,'observation')} render={e=><><div className="row-main"><b>{e.name} · {e.value}</b><small>{w.entities[e.source].name} · {dates.format(new Date(e.at))} · {e.confidence*100}% de confianza simulada</small></div><Tag>{e.state}</Tag>{e.state==='Observada'&&<Form label="Confirmar y asignar" onSubmit={d=>run('confirm',{...d,id:e.id})}>
    <Field name="department" label="Equipo" options={['Seguridad','Mantenimiento','Limpieza']}/>
    <label className="check"><input type="checkbox" name="blocking"/> Bloquear la instalación durante la intervención</label>
  </Form>}</>}/></Card>
  {(!participant||w.entities.entrada)&&<><Card title="Validación de acceso" icon={ShieldCheck}><Form label="Validar código" onSubmit={d=>run('access',d)}><Field name="code" label="Código de invitación o carnet"/></Form></Card>
  <Records w={w} type="invite" title="Invitaciones de acceso"  actions={e=>e.state!=='Salió'&&<button className="outline" onClick={()=>run('access',{id:e.id,direction:e.state==='Invitado'?'entrada':'salida'})}>{e.state==='Invitado'?'Validar entrada':'Registrar salida'}</button>}/>
  <Records w={w} type="access" title="Historial de accesos"/></>}
  </div><TaskBoard w={w} role="security" run={run}/></>;
}
function WeddingDesk({w,role,run}) {
  const memberId=useContext(MemberContext);
  return <>
    {role==='member'&&<Card title="Solicitar matrimonio" icon={Flag}><Form label="Enviar solicitud de matrimonio" onSubmit={d=>run('weddingRequest',{...d,start:ecuadorTime(d.start)})}>
      <Field name="name" label="Nombre del evento"/>
      <Field name="site" label="Salón" options={opts(list(w,'site').filter(e=>e.category==='Eventos'))}/>
      <Field name="start" label="Fecha del matrimonio" type="datetime-local" defaultValue={future()}/>
      <Field name="duration" label="Duración en minutos" type="number" min={1} defaultValue={180}/>
      <Field name="guests" label="Invitados" type="number" min={1} defaultValue={120}/>
    </Form></Card>}
    <Records w={w} type="eventRequest" title="Solicitudes y cotizaciones" filter={e=>role!=='member'||e.member===memberId} actions={e=><>
      {e.budget&&<strong>{money(e.budget*100)}</strong>}
      {role==='member'&&e.state==='Cotizada'&&<button className="primary" onClick={()=>run('acceptWedding',{id:e.id})}>Confirmar contratación simulada</button>}
      {role==='events'&&e.state==='Solicitada'&&<Form label="Enviar cotización" onSubmit={d=>run('quoteWedding',{...d,id:e.id})}>
        <Field name="budget" label="Importe de cotización" type="number" min={1}/>
        <Field name="contract" label="Referencia de contrato"/>
        <Field name="catering" label="Servicios incluidos"/>
        <Field name="dish" label="Plato de catering" required={false} options={[[ '', 'Sin plato seleccionado' ],...opts(list(w,'dish'))]}/>
        <Field name="servings" label="Porciones de catering" type="number" min={1} defaultValue={1}/>
      </Form>}
    </>}/>
  </>;
}

function OrganizationChart({w,run,participant}) {
  const openEntity=useContext(EntityContext);
  const root=participant?.unit||'ctgc';
  const [id,setId]=useState(root);
  const byId=w.entities[id]||w.entities[root];
  const units=list(w,'organization').filter(e=>e.parent===byId.id);
  return <Card title="Organización del club" icon={Building2}>
    <div className="site-info">
      {w.entities[byId.parent]&&<button className="link" onClick={()=>setId(byId.parent)}>Volver a {w.entities[byId.parent].name}</button>}
      <h3>{byId.name}</h3><Tag>{byId.category}</Tag>
      <button className="link" onClick={()=>openEntity(byId.id)}>Abrir ficha de entidad</button>
    </div>
    <Rows data={units} empty="Esta unidad todavía no tiene subunidades." render={e=><button className="plain entity-name" onClick={()=>setId(e.id)}><b>{e.name}</b> <ChevronRight size={13}/></button>}/>
    <Form label="Crear unidad" onSubmit={d=>run('newUnit',{...d,parent:byId.id})}><Field name="name" label="Nombre de la nueva unidad"/></Form>
    {connected&&<ParticipantAccess key={byId.id} unit={byId} members={!participant&&byId.id==='ctgc'?list(w,'member').filter(member=>member.state==='Activa'):[]} {...{participant}}/>}
  </Card>;
}

function ParticipantAccess({unit,participant,members}) {
  const [grants,setGrants]=useState([]);
  const [invitation,setInvitation]=useState('');
  const [error,setError]=useState('');
  const refresh=()=>listParticipants().then(({grants})=>setGrants(grants));
  useEffect(()=>{
    refresh().catch(error=>setError(error.message));
  },[]);
  async function issue(data) {
    setError('');
    setInvitation('');
    try{
      const result=await inviteParticipant({...data,unit:unit.id});
      setInvitation(result.key);
      await refresh();
    }catch(error){setError(error.message);}
  }
  async function assign(data) {
    setError('');
    try{
      await assignParticipant({...data,unit:unit.id});
      await refresh();
    }catch(error){setError(error.message);}
  }
  async function revoke(grant) {
    setError('');
    try{
      await revokeParticipant(grant.id);
      setInvitation('');
      await refresh();
    }catch(error){setError(error.message);}
  }
  const assignable=new Map(grants.filter(grant=>grant.effective&&grant.accepted).map(grant=>[grant.person,grant.name]));
  const profiles=participantRoles.filter(role=>role!=='manager'||participant?.unit!==unit.id).map(role=>[role,roles[role]]);
  return <section className="site-info" aria-label="Acceso del equipo">
    <h3>Acceso del equipo</h3>
    <Form label="Crear invitación de acceso" onSubmit={issue}>
      <Field name="name" label="Nombre del participante"/>
      <Field name="role" label="Perfil autorizado" options={profiles}/>
    </Form>
    {members.length>0&&<Form label="Crear invitación para Mi Club" onSubmit={data=>issue({...data,role:'member'})}>
      <Field name="member" label="Socio para la invitación" options={opts(members)}/>
    </Form>}
    {assignable.size>0&&<Form label="Asignar acceso adicional" onSubmit={assign}>
      <Field name="person" label="Identidad existente" options={[...assignable]}/>
      <Field name="role" label="Perfil adicional" options={profiles}/>
    </Form>}
    {invitation&&<label className="field">Código de invitación<input readOnly value={invitation} onFocus={event=>event.target.select()}/></label>}
    {error&&<p role="alert">{error}</p>}
    <Rows data={grants.filter(grant=>grant.unit===unit.id)} empty="Todavía no hay accesos asignados."
      render={grant=><><div className="row-main"><b>{grant.name}</b>
        <small>{roles[grant.role]} · {grant.effective?(grant.accepted?'Activo':Date.now()>grant.expires?'Expirado':'Por aceptar'):'Revocado'}</small></div>
        {grant.effective&&<button className="outline" onClick={()=>revoke(grant)}>Revocar acceso</button>}</>}/>
  </section>;
}

function EventOperations({w,run}) {
  const events=list(w,'event').filter(event=>event.state!=='Cerrado');
  return <Card title="Invitados y logística del evento" icon={Flag}>
    {events.length>0&&<>
      <Form label="Registrar invitado del evento" onSubmit={data=>run('eventGuest',data)}>
        <Field name="id" label="Evento para el invitado" options={opts(events)}/>
        <Field name="name" label="Nombre del asistente"/>
      </Form>
      <Form label="Programar apoyo del evento" onSubmit={data=>run('eventTask',data)}>
        <Field name="id" label="Evento para la tarea" options={opts(events)}/>
        <Field name="name" label="Actividad de apoyo"/>
        <Field name="department" label="Equipo de apoyo" options={['Eventos','Seguridad','Limpieza','Mantenimiento']}/>
        <Field name="procedure" label="Tipo de apoyo" options={['Montaje','Logística','Inspección','Accesos']}/>
      </Form>
    </>}
    <Rows data={list(w,'invite').filter(invite=>invite.event)} render={invite=><>
      <div className="row-main"><b>{invite.name}</b><small>{w.entities[invite.event]?.name} · Código {invite.code}</small></div>
      <Tag>{invite.state}</Tag>
    </>}/>
  </Card>;
}

function EventResults({world}) {
  return <Card title="Ejecución económica de eventos" icon={Wallet}>
    <Rows data={list(world,'event')} render={event=>{
      const result=eventOutcome(world,event.id);
      return <div className="row-main">
        <b>{event.name}</b>
        <small>Presupuesto {money(result.reserved)} · Contratado {money(result.committed)} · Cobrado {money(result.received)}</small>
        <small>Insumos consumidos {money(result.inventory)} · Egresos vinculados {money(result.direct)} · Costo registrado {money(result.cost)}</small>
      </div>;
    }}/>
  </Card>;
}

function InstitutionalPlanner({w}) {
  const openEntity=useContext(EntityContext);
  const [day,setDay]=useState(future().slice(0,10));
  const start=Date.parse(day+'T00:00:00-05:00');
  const schedule=operationalSchedule(w,start,start+86400000);
  const kinds={reservation:'Reserva',session:'Actividad deportiva',tee:'Golf',dining:'Restaurante',
    event:'Evento',shift:'Turno',order:'Preparación',task:'Intervención'};
  return <Card title="Planificación institucional" icon={CalendarDays}>
    <label className="field">Fecha de planificación<input type="date" value={day} onChange={event=>setDay(event.target.value)}/></label>
    <Rows data={schedule} empty="No hay actividades para esta fecha." render={item=><>
      <button className="plain row-main" onClick={()=>openEntity(item.id)}><b>{item.name}</b>
        <small>{dates.format(item.start)} · {kinds[item.type]} · {w.entities[item.site]?.name}</small>
        <small>{w.entities[item.staff??item.assignee]?.name??item.department}</small>
      </button>
      <Tag>{item.state}</Tag>
    </>}/>
  </Card>;
}
function StaffSchedule({w,run}) {
  const openEntity=useContext(EntityContext);
  return <Card title="Programación de turnos" icon={CalendarDays}>
    <Form label="Programar turno" onSubmit={data=>run('scheduleShift',{...data,start:ecuadorTime(data.start)})}>
      <Field name="name" label="Nombre del turno" defaultValue="Turno programado"/>
      <Field name="staff" label="Persona del turno" options={opts(list(w,'staff'))}/>
      <Field name="site" label="Instalación del turno" options={opts(list(w,'site'))}/>
      <Field name="start" label="Inicio del turno" type="datetime-local" defaultValue={future()}/>
      <Field name="duration" label="Duración del turno (minutos)" type="number" min={1} max={720} defaultValue={480}/>
    </Form>
    <Rows data={list(w,'shift')} empty="Aún no hay turnos programados." render={shift=><>
      <button type="button" className="plain row-main" onClick={()=>openEntity(shift.id)}>
        <b>{shift.name} · {w.entities[shift.staff]?.name}</b><small>{dates.format(shift.start)} · {w.entities[shift.site]?.name}</small>
        {shift.checkInAt&&<small>Entrada · {dates.format(new Date(shift.checkInAt))}</small>}
        {shift.checkOutAt&&<small>Salida · {dates.format(new Date(shift.checkOutAt))}</small>}
      </button>
      <Tag>{shift.state}</Tag>
      {shift.state==='Programado'&&<button className="outline" onClick={()=>run('shiftAttendance',{id:shift.id,direction:'entrada'})}>Registrar entrada</button>}
      {shift.state==='En curso'&&<button className="outline" onClick={()=>run('shiftAttendance',{id:shift.id,direction:'salida'})}>Registrar salida</button>}
    </>}/>
  </Card>;
}

function StaffDirectory({w,run}) {
  const units=list(w,'organization');
  return <>
    <Card title="Alta de personal" icon={Users}>
      <Form label="Registrar empleado" onSubmit={data=>run('hireStaff',data)}>
        <Field name="name" label="Nombre del empleado"/>
        <Field name="position" label="Cargo"/>
        <Field name="unit" label="Unidad del empleado" options={opts(units)}/>
      </Form>
    </Card>
    <Records w={w} type="staff" title="Equipo · turnos y asistencia"
      actions={person=>!person.position&&<button className="outline" onClick={()=>run('staff',{id:person.id})}>
        {person.state==='Presente'?'Registrar salida':'Marcar asistencia'}
      </button>}/>
  </>;
}

function PurchaseApprovals({w,run}) {
  return <Records w={w} type="purchase" title="Compras por aprobar" filter={purchase=>purchase.state==='Por aprobar'}
    actions={purchase=><button className="outline" onClick={()=>run('approvePurchase',{id:purchase.id})}>Aprobar solicitud</button>}/>;
}
function InventoryTransfer({w,run}) {
  return <Card title="Traslado de existencias" icon={Box}>
    <Form label="Registrar traslado" onSubmit={data=>run('transferStock',data)}>
      <Field name="stock" label="Existencia de origen" options={list(w,'stock').map(stock=>[stock.id,
        stock.name+' · '+(w.entities[stock.site]?.name??'Bodega central')])}/>
      <Field name="site" label="Ubicación de destino" options={opts(list(w,'site'))}/>
      <Field name="qty" label="Cantidad por trasladar" type="number" min={1}/>
    </Form>
  </Card>;
}

function FinancialResults({w}) {
  const openEntity=useContext(EntityContext);
  return <Card title="Resultados por unidad" icon={Wallet}>
    <Rows data={financialResults(w.entities)} render={row=><div className="row-main">
      {row.unit?<button className="plain entity-name" onClick={()=>openEntity(row.unit)}><b>{row.name}</b></button>:<b>{row.name}</b>}
      <small>Ingresos {money(row.revenue)} · Gastos {money(row.expenses)} · Insumos consumidos {money(row.materials)}</small>
      <small>Por cobrar {money(row.receivable)} · Por pagar {money(row.payable)} · Resultado registrado {money(row.balance)}</small>
    </div>}/>
  </Card>;
}

function OperationsAudit({w}) {
  const openEntity=useContext(EntityContext);
  const [profile,setProfile]=useState(''),[search,setSearch]=useState(''),[day,setDay]=useState(''),[limit,setLimit]=useState(30);
  const start=Date.parse(day+'T00:00:00-05:00');
  const query=search.trim().toLocaleLowerCase('es-EC');
  const descriptions={...names,hireStaff:'Alta de personal',scheduleShift:'Turno programado',
    shiftAttendance:'Asistencia de turno registrada',payroll:'Nómina registrada',eventGuest:'Invitado registrado',
    eventTask:'Tarea de evento registrada',transferStock:'Traslado registrado',approvePurchase:'Compra aprobada'};
  const available=new Set(w.events.map(event=>event.role));
  const matches=w.events.filter(event=>{
    const at=Date.parse(event.at);
    if(profile&&event.role!==profile)return false;
    if(day&&!(at>=start&&at<start+86400000))return false;
    return !query||[event.name,event.actorName,descriptions[event.action]??event.action]
      .some(value=>value?.toLocaleLowerCase('es-EC').includes(query));
  });
  return <Card title="Auditoría operativa" icon={Activity}>
    <div className="toolbar audit-filters">
      <label className="field">Buscar operación<input type="search" value={search} onChange={event=>{setSearch(event.target.value);setLimit(30);}}/></label>
      <label className="field">Perfil<select aria-label="Perfil de la operación" value={profile} onChange={event=>{setProfile(event.target.value);setLimit(30);}}>
        <option value="">Todos los perfiles</option>
        {Object.entries(roles).filter(([key])=>available.has(key)).map(([key,name])=><option value={key} key={key}>{name}</option>)}
      </select></label>
      <label className="field">Fecha de la operación<input type="date" value={day} onChange={event=>{setDay(event.target.value);setLimit(30);}}/></label>
    </div>
    <Rows data={matches.slice(0,limit)} empty="No hay operaciones para estos filtros." render={event=><div className="row-main">
      <b>{descriptions[event.action]??event.action}</b>
      {w.entities[event.subject]?<button type="button" className="plain entity-name" onClick={()=>openEntity(event.subject)}>{event.name}</button>:<small>{event.name}</small>}
      <small>{[event.actorName,roles[event.role],dates.format(new Date(event.at))].filter(Boolean).join(' · ')}</small>
    </div>}/>
    {matches.length>limit&&<button className="outline" onClick={()=>setLimit(value=>value+30)}>Ver más operaciones</button>}
  </Card>;
}

function Management({w,role,run,participant}) {
  if(role==='maintenance'||role==='cleaning')return <TaskBoard {...{w,role,run,participant}}/>;
  const config={
    membership:['Alta familiar','member',[['name','Nombre del socio'],['family','Familia']]],
    finance:['Registrar egreso','journal',[['name','Concepto'],['amount','USD','number'],['budget','Presupuesto asociado',[['','Sin asociar'],...opts(list(w,'budget'))],undefined,false],
      ['event','Evento',[['','Sin asociar'],...opts(list(w,'event').filter(event=>event.state!=='Cerrado'))],undefined,false],
      ['task','Intervención asociada',[['','Sin asociar'],...list(w,'task').map(task=>[task.id,task.name+' · '+(w.entities[task.site]?.name??task.department)])],undefined,false]]],
    manager:['Nuevo presupuesto','budget',[['name','Concepto'],['amount','USD','number']]],
    purchase:['Solicitud de compra','purchase',[['stock','Insumo',list(w,'stock').map(stock=>[stock.id,
      stock.name+' · '+(w.entities[stock.site]?.name??'Bodega central')])],['supplier','Proveedor',opts(list(w,'supplier').filter(supplier=>supplier.state==='Activo'))],
      ['qty','Cantidad','number']]],
    events:['Programar evento','event',[['name','Nombre del evento'],['site','Salón',opts(list(w,'site').filter(e=>e.category==='Eventos'))],['start','Inicio · Ecuador','datetime-local'],['duration','Duración en minutos','number'],['guests','Asistentes','number'],['budget','Presupuesto USD','number'],['contract','Referencia de contrato'],['catering','Servicio de catering'],['dish','Plato para catering',[['','Sin comanda'],...opts(list(w,'dish'))],undefined,false],['servings','Porciones de catering','number',1,false]]]
  };
  const spec=config[role];
  return <div className="work-grid">
    {spec&&<Card title={spec[0]} icon={ClipboardList}><Form label="Guardar" onSubmit={data=>run(spec[1],{...data,...(role==='purchase'?{requiresApproval:true}:{}),...(data.start?{start:ecuadorTime(data.start)}:{})})}>{spec[2].map(([name,label,f,initial,required])=><Field key={name} {...{name,label}} options={Array.isArray(f)?f:undefined} type={typeof f==='string'?f:undefined} min={1} required={required} defaultValue={f==='datetime-local'?future():initial}/>)}</Form></Card>}
    {role==='membership'&&<><Records w={w} type="member" title="Socios y familias"/><Records w={w} type="agreement" title="Convenios"/><Card title="Cuotas de membresía" icon={Wallet}><Form label="Registrar cuota" onSubmit={d=>run('dues',d)}><Field name="id" label="Socio" options={opts(list(w,'member'))}/><Field name="amount" label="USD" type="number" min={1}/></Form></Card><Invite w={w} run={run}/></>}
    {role==='hr'&&<><StaffSchedule {...{w,run}}/><StaffDirectory {...{w,run}}/><Card title="Nómina simulada" icon={Wallet}><Form label="Registrar nómina" onSubmit={d=>run('payroll',d)}><Field name="id" label="Empleado" options={opts(list(w,'staff'))}/><Field name="amount" label="Importe USD" type="number" min={1}/></Form></Card><DepartmentTasks w={w} run={run} department="Recursos humanos"/></>}
    {role==='finance'&&<><PurchaseApprovals {...{w,run}}/><FinancialResults w={w}/><Records w={w} type="entry" title="Libro de movimientos" extra={<button className="outline" onClick={()=>run('close',{})}>Conciliar y cerrar</button>}/><Records w={w} type="entry" title="Cuentas por cobrar y pagar" filter={e=>['Por cobrar','Por pagar'].includes(e.account)} actions={e=>!e.settled&&<button className="outline" onClick={()=>run('settle',{id:e.id})}>{e.account==='Por cobrar'?'Registrar cobro':'Registrar pago'}</button>}/><Records w={w} type="close" title="Cierres"/><Records w={w} type="receipt" title="Recibos"/><DepartmentTasks w={w} run={run} department="Contabilidad"/></>}
    {role==='manager'&&<><OrganizationChart {...{w,run,participant}}/><InstitutionalPlanner w={w}/><FinancialResults w={w}/><PurchaseApprovals {...{w,run}}/><Records w={w} type="budget" title="Presupuestos" actions={e=><small>Ejecutado: {money(-list(w,'entry').filter(m=>m.budget===e.id).reduce((sum,m)=>sum+m.amount,0))}</small>}/><Card title="Documentos y contratos" icon={ClipboardList}><Form label="Registrar documento" onSubmit={d=>run('document',d)}><Field name="name" label="Documento"/></Form><Rows data={list(w,'document')} render={e=><b>{e.name}</b>}/></Card><Records w={w} type="entry" title="Ingresos y egresos"/><OperationsAudit w={w}/></>}
    {role==='events'&&<><EventResults world={w}/><EventOperations {...{w,run}}/><Card title="Salón principal" icon={Flag}><img className="venue-photo" src={import.meta.env.BASE_URL+'media/salon.webp'} alt="Salón de eventos, imagen referencial"/><p className="empty">Imagen referencial · consulta la capacidad y la agenda al programar.</p></Card><Records w={w} type="event" title="Salones y eventos" actions={e=>e.state!=='Cerrado'&&<button className="outline" onClick={()=>run('eventClose',{id:e.id})}>Cerrar evento</button>}/><DepartmentTasks w={w} run={run} department="Eventos"/></>}
    {role==='purchase'&&<><Records w={w} type="purchase" title="Órdenes y recepción" actions={e=>e.state!=='Por aprobar'&&e.received<e.qty&&<Form label="Recibir" onSubmit={d=>run('receive',{id:e.id,qty:d.qty})}><Field name="qty" label="Unidades" type="number" min={1} defaultValue={e.qty-e.received}/></Form>}/><InventoryTransfer {...{w,run}}/><Records w={w} type="stock" title="Existencias por ubicación"/>
      <Records w={w} type="transfer" title="Traslados de inventario"/><Card title="Alta de proveedor" icon={Box}>
        <Form label="Crear proveedor" onSubmit={data=>run('supplier',data)}><Field name="name" label="Nombre del proveedor"/>
          <Field name="contact" label="Referencia de contacto" required={false}/></Form></Card><Records w={w} type="supplier" title="Proveedores"/><Records w={w} type="movement" title="Movimientos"/><DepartmentTasks w={w} run={run} department="Compras"/></>}
  </div>;
}
function Invite({w,run,personal=false}) {
  const memberId=useContext(MemberContext);
  return <Card title="Invitaciones" icon={Users}><Form label="Emitir invitación" onSubmit={d=>run('invite',d)}><Field name="name" label="Nombre del invitado"/></Form><Rows data={list(w,'invite').filter(e=>!personal||(e.member??'m1')===memberId)} render={e=><><div className="row-main"><b>{e.name}</b><small>Código {e.code}</small></div><Tag>{e.state}</Tag></>}/></Card>;
}
const intros={ops:'Supervisa instalaciones, servicios y actividad del club desde un mismo entorno.',member:'Reserva, consulta tus servicios y organiza tu próxima visita.',manager:'Supervisión institucional, trazabilidad y decisiones operativas.',membership:'Familias, beneficios, convenios e invitados.',finance:'Movimientos, cuentas, recibos y cierres simulados.',hr:'Turnos y coordinación del personal del club.',food:'Carta, recetas y existencias por establecimiento.',waiter:'Mesas, comandas y entrega de pedidos.',kitchen:'Preparación por estación y seguimiento de comandas.',pos:'Liquidación de cuentas y cierre de caja.',purchase:'Abastecimiento, recepción y movimientos de bodega.',sports:'La agenda de instalaciones, clases y torneos.',events:'Coordina salones, catering y equipos del club.',cleaning:'Tareas, desinfección e inspección por instalación.',maintenance:'Activos, órdenes de trabajo y disponibilidad.',security:'Accesos, cámaras y observaciones del recinto.'};
const tours={
  personal:{
    title:'Jornada del socio y su familia',
    steps:[
      ['member','Reserva una cancha para tu familia y comprueba la confirmación en la agenda.','reservas'],
      ['member','Programa una salida de golf con Juan y Pedro. La invitación aparece en la agenda de cada socio.','agenda'],
      ['member','Reserva el almuerzo en Hoyo 19 y la cena en el Snack Bar. Abre la carta desde el contexto de la reserva.','agenda'],
      ['member','Elige un plato para tu mesa. Envía el pedido y comprueba su estado.','carta'],
      ['kitchen','Abre la estación correspondiente e inicia la preparación. Marca el plato listo.'],
      ['waiter','Confirma la entrega y revisa las solicitudes de servicio.'],
      ['pos','Liquida la cuenta simulada y abre el recibo.'],
      ['member','Consulta tu agenda, el pedido y su estado. Registra una reseña si ya se liquidó.','carta'],
      ['member','Emite una invitación para un visitante desde el carnet familiar.','familia'],
      ['security','Valida el código del invitado y registra entrada y salida.']
    ]
  },
  administration:{
    title:'Administración y operación institucional',
    steps:[
      ['ops','Explora el recinto y abre la ficha de una instalación.'],
      ['manager','Abre la organización, crea una unidad y emite una invitación con el perfil y el ámbito autorizados.'],
      ['hr','Programa un turno y consulta las asignaciones del equipo.'],
      ['manager','Revisa los turnos, reservas y eventos en Planificación institucional.'],
      ['member','Solicita un matrimonio indicando salón, horario y asistentes.','eventos'],
      ['events','Cotiza el evento con una referencia de contrato y el catering.'],
      ['member','Abre tu solicitud y confirma la contratación simulada.','eventos'],
      ['purchase','Revisa la orden de catering, registra su recepción y consulta las existencias.'],
      ['food','Envía el catering a cocina cuando los insumos estén disponibles.'],
      ['kitchen','Prepara el catering y marca la comanda como lista.'],
      ['waiter','Confirma la entrega del catering.'],
      ['finance','Revisa las cuentas del evento, registra el cobro y verifica los egresos vinculados.'],
      ['security','Emite una observación simulada y confírmala asignándola a mantenimiento o limpieza.'],
      ['maintenance','Atiende la intervención, inspecciona y verifica la recuperación de la instalación.'],
      ['ops','Comprueba la disponibilidad recuperada y el historial de la instalación en el gemelo digital.']
    ]
  }
};
function App(){
  const [w,setW]=useState(null),[role,setRole]=useState(guestTableId?'member':'ops'),[selected,select]=useState(''),[toast,setToast]=useState(''),[memberTab,setMemberTab]=useState(guestTableId?'carta':'agenda'),[opsTab,setOpsTab]=useState('recinto'),[guide,setGuide]=useState(-1),[busy,setBusy]=useState(false),[dialog,setDialog]=useState(''),[menu,setMenu]=useState(false),[entityStack,setEntityStack]=useState([]);
  const [memberId,setMemberId]=useState('m1');
  const [tourId,setTourId]=useState('administration'),[showTours,setShowTours]=useState(false);
  const tour=tours[tourId].steps;
  const [signedIn,setSignedIn]=useState(hasDemoKey);
  const [participant,setParticipant]=useState(null);
  const [loginError,setLoginError]=useState('');
  const [pendingCore,setPendingCore]=useState(0);
  const acceptShared=({world,corePending=0,sessionId,participant:identity},changedContext=false)=>{
    setW(previous=>changedContext||!previous||world.generation!==previous.generation||world.revision>=previous.revision?world:previous);
    setPendingCore(corePending);
    if(identity){
      setParticipant(identity);
      setRole(identity.role);
      if(identity.member)setMemberId(identity.member);
    }
    if(guestTableId){
      setTableSession(sessionId);
      setTableContext(world.entities[guestTableId]);
    }
  };
  function signOut(){
    clearDemoKey();
    setSignedIn(false);
    setParticipant(null);
    setRole('ops');
    setW(null);
  }
  async function signIn(event){
    event.preventDefault();
    const access=new FormData(event.currentTarget).get('access').trim();
    setBusy(true);
    setLoginError('');
    try {
      acceptShared(await openDemo(access));
      setSignedIn(true);
    } catch(error) {
      setLoginError(error.status===401?error.message:'No se pudo abrir la demostración compartida. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }
  async function switchContext(id){
    setBusy(true);
    try{
      const result=await switchParticipant(id);
      setEntityStack([]);
      select('');
      setDialog('');
      setMeal(null);
      acceptShared(result,true);
    }catch(error){
      setToast(error.message);
    }finally{
      setBusy(false);
    }
  }
  const [tableSession,setTableSession]=useState(null);
  const [meal,setMeal]=useState(null);
  const showEntity=id=>{if(!tableContext&&canInspect(w?.entities[id],role,memberId))setEntityStack(stack=>stack.at(-1)===id?stack:[...stack,id]);};
  const [tableContext,setTableContext]=useState(null);
  const changeRole=(r,id='')=>{
    if(location.hash.startsWith('#mesa/'))history.replaceState(null,'',location.pathname+location.search);
    setMeal(null);setTableContext(null);setRole(r);select(id);setOpsTab('recinto');if(r==='member')setMemberTab('agenda');window.scrollTo(0,0);};
  useEffect(()=>{
    if(connected&&!signedIn&&!guestTableId)return;
    let active=true,syncing=false;
    const sync=async()=>{
      if(syncing)return;
      syncing=true;
      try {
        if(connected){
          const result=await readDemo();
          if(active)acceptShared(result);
        }else{
          const world=await read();
          if(active)setW(world);
        }
      }catch(error){
        if(!active)return;
        if(connected&&!guestTableId&&error.status===401){
          signOut();
          setLoginError(error.message);
        }else setToast(error.message);
      }finally{
        syncing=false;
      }
    };
    sync();
    const timer=connected?window.setInterval(sync,2500):null;
    if(!connected)changes.addEventListener('message',sync);
    window.addEventListener('focus',sync);
    return ()=>{
      active=false;
      if(timer!==null)window.clearInterval(timer);
      if(!connected)changes.removeEventListener('message',sync);
      window.removeEventListener('focus',sync);
    };
  },[signedIn,participant?.grant]);
  useEffect(()=>{
    if(!w||connected)return;
    function followTable(){
      const table=tableFromLocation(w);
      if(!table)return;
      const storageKey='ctgc-table-session:'+table.id;
      const session=sessionStorage.getItem(storageKey)||crypto.randomUUID();
      sessionStorage.setItem(storageKey,session);
      setTableSession(session);setTableContext(table);setRole('member');setMemberTab('carta');
    }
    followTable();
    window.addEventListener('hashchange',followTable);
    return ()=>window.removeEventListener('hashchange',followTable);
  },[Boolean(w)]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),4200);return ()=>clearTimeout(timer);},[toast]);
  async function run(action,data,{quiet=false}={}){
    if(busy)return false;
    setBusy(true);
    try{
      const context=tableContext?{tableId:tableContext.id,tableSession}:{memberId};
      if(connected)acceptShared(await writeDemo(role,action,data,context,w.generation));
      else setW(await write(role,action,data,context));
      if(!quiet)setToast(names[action]||'Operación guardada');return true;
    }catch(e){setToast(e.message);return false;}finally{setBusy(false);}
  }
  async function restoreScenario(){
    setBusy(true);
    try{
      if(connected)acceptShared(await restorePractice(w),true);
      else setW(await reset());
      changeRole('ops');
      setDialog('');
      setToast('Escenario de prueba restaurado');
    }catch(error){
      setToast(error.message);
    }finally{
      setBusy(false);
    }
  }
  function step(i,id=tourId){
    const next=tours[id].steps[i];
    setTourId(id);
    setGuide(i);
    if(next){
      changeRole(next[0]);
      if(next[2])setMemberTab(next[2]);
    }
  }
  function startTour(id){
    setShowTours(false);
    setMemberId('m1');
    step(0,id);
  }
  const navigation=tableContext?[]:profileNavigation[role];
  const navigate=target=>{
    if(role==='member'){setMeal(null);setMemberTab(target);window.scrollTo(0,0);return;}
    if(role==='ops'){setOpsTab(target);window.scrollTo(0,0);return;}
    const section=Array.from(document.querySelectorAll('[data-section]')).find(node=>node.dataset.section===target);
    section?.scrollIntoView({block:'start'});
  };
  const navItems=className=>navigation.map(([label,Icon,target])=>{
    const active=role==='ops'?opsTab===target:role==='member'?memberTab===target:false;
    return <button className={className+(active?' active':'')} aria-current={active?'location':undefined}
      onClick={()=>navigate(target)} key={target}><Icon size={18}/>{label}</button>;
  });
  if(connected&&!signedIn&&!guestTableId)return <main className="demo-login">
    <h1>Entity Intelligent Club</h1>
    <form onSubmit={signIn}>
      <label>Código de la demostración <input name="access" type="password" required autoComplete="off" maxLength={200}/></label>
      <button type="submit" className="primary" disabled={busy}>Entrar</button>
    </form>
    {loginError&&<p role="alert">{loginError}</p>}
  </main>;
  if(!w)return <p role="status">{toast||'Abriendo Entity Intelligent Club…'}</p>;
  return <EntityContext.Provider value={showEntity}><MemberContext.Provider value={memberId}><div className="app">
    <header className="topbar"><div className="brand"><span className="logo"><Command size={25}/></span><div><b>Entity <span>Intelligent Club</span></b><small>CUENCA TENIS & GOLF CLUB</small></div></div>
    {participant&&<div className="top-actions">
      {participant.contexts?.length>1&&<label className="field">Ámbito activo
        <select value={participant.grant} disabled={busy} onChange={event=>switchContext(event.target.value)}>
          {participant.contexts.map(scope=><option value={scope.id} key={scope.id}>{scope.name} · {roles[scope.role]}</option>)}
        </select>
      </label>}
      <button className="outline" onClick={signOut}>Cerrar sesión</button>
    </div>}{!guestTableId&&!participant&&<div className="top-actions"><button className="outline presentation" aria-label="Presentación" onClick={()=>setShowTours(true)}><Play size={14}/> <span>Presentación</span></button><button className="app-launch-button" aria-haspopup="dialog" aria-expanded={menu} onClick={()=>setMenu(true)}><LayoutGrid size={17}/> Aplicaciones</button><button className="icon bell" aria-label="Actividad" onClick={()=>setDialog('activity')}><Bell size={18}/></button></div>}</header>
    {!tableContext&&<aside className="sidebar"><span className="nav-label">{role==='member'?'MI CLUB':familyFor(role)?.name.toUpperCase()}</span><nav aria-label="Navegación de la aplicación">{navItems('nav')}</nav><div className="sidebar-bottom"><button className="nav" onClick={()=>setDialog('about')}><CircleHelp size={17}/> Acerca de la demo</button><small>POWERED BY ENTITY OS</small></div></aside>}
    <main className={tableContext?'table-workspace':undefined}>
      <div className="breadcrumb">CTGC <ChevronRight size={13}/> {role==='ops'?'Operaciones':roles[role]}{participant&&<><ChevronRight size={13}/> {w.entities[participant.unit]?.name} · {participant.name}</>}</div>
      <div className="page-heading"><div><h1>{role==='ops'?'Club Operations Center':tableContext?'Carta de mesa':role==='member'?'Mi Club':roles[role]}</h1><p>{intros[role]}</p></div><span className="demo"><i/> {practice?'Escenario de prueba':connected?'Demo compartida':'Demo local'}</span></div>
      {guide>=0&&<div className="guide"><Play size={17}/><span><b>{tours[tourId].title} · {guide+1} / {tour.length}</b> {tour[guide][1]}</span><button className="outline" onClick={()=>step(guide+1<tour.length?guide+1:-1)}>{guide+1<tour.length?'Continuar':'Finalizar'}</button><button className="icon" aria-label="Cerrar presentación" onClick={()=>step(-1)}><X size={16}/></button></div>}
      {role==='ops'&&<><nav className="tabs">{[['recinto','Vista del recinto'],['tareas','Tareas e incidencias']].map(([id,label])=><button key={id} className={opsTab===id?'selected':''} onClick={()=>setOpsTab(id)}>{label}</button>)}</nav>{opsTab==='recinto'?<Global key={participant?.grant??role} {...{w,role,select,selected,run,participant}} go={changeRole}/>:<TaskBoard {...{w,role,run,participant}}/>}</>}
      {role==='member'&&tableContext&&<Food key={tableContext.id} {...{w,role,run,tableContext,tableSession}}/>}
      {role==='member'&&!tableContext&&<><div className="member-banner" style={{backgroundImage:'linear-gradient(90deg,#111a13e8,#111a1322),url('+import.meta.env.BASE_URL+'media/tennis.webp)'}}><div><small>CUENCA TENIS & GOLF CLUB</small><h2>{w.entities[memberId]?.name??'Socio'}</h2><p>Consulta tus reservas y servicios del club.</p></div>{!participant&&<label className="field">Perfil del escenario<select aria-label="Perfil de socio de demostración" value={memberId} onChange={e=>{setMemberId(e.target.value);setMeal(null);setEntityStack([]);}}>{opts(list(w,'member')).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>}</div><nav className="tabs">{[['agenda','Agenda'],['reservas','Reservas deportivas'],['social','Espacios sociales'],['carta','Gastronomía'],['familia','Carnet y familia'],['eventos','Eventos'],['3d','Recinto en 3D']].map(([id,label])=><button className={memberTab===id?'selected':''} key={id} onClick={()=>{setMeal(null);setMemberTab(id);}}>{label}</button>)}</nav>{memberTab==='agenda'&&<FamilyAgenda {...{w,run}} onDining={e=>{setMeal(e);setMemberTab('carta');}}/>}{memberTab==='reservas'&&<><Booking key={'sports-'+memberId} {...{w,run}} personal/><SportsActivities {...{w,role,run}}/></>}{memberTab==='social'&&<Booking key={'social-'+memberId} {...{w,run}} area="social" personal/>}{memberTab==='carta'&&<Food key={meal?.id||memberId} {...{w,role,run}} dining={meal}/>}{memberTab==='familia'&&<div className="work-grid"><Records w={w} type="member" title="Carnet digital" filter={e=>participantsFor(w,memberId).some(person=>person.id===e.id)}/><Invite {...{w,run}} personal/><Records w={w} type="agreement" title="Convenios"/></div>}{memberTab==='eventos'&&<><WeddingDesk {...{w,role,run}}/><Records w={w} type="event" title="Eventos del club"/></>}{memberTab==='3d'&&<Global {...{w,role,select,selected,run}} go={changeRole} spatialOnly/>}</>}
      {role==='sports'&&<><Booking key={participant?.grant??role} {...{w,run}}/><SportsActivities {...{w,role,run}}/><Records w={w} type="tee" title="Salidas de golf"/></>}
      {['food','waiter','kitchen','pos'].includes(role)&&<Food key={participant?.grant??role} {...{w,role,run}}/>}
      {role==='security'&&<Security key={participant?.grant??role} {...{w,run,selected,select,participant}} go={changeRole}/>}
      {['manager','membership','finance','hr','purchase','events','cleaning','maintenance'].includes(role)&&<Management key={participant?.grant??role} {...{w,role,run,participant}}/>}{role==='events'&&<><WeddingDesk {...{w,role,run}}/><Booking {...{w,run}} area="social"/></>}
      <footer>Entity Intelligent Club <span>Modelo referencial · datos simulados</span></footer>
    </main>
    {!tableContext&&<nav className="mobile-dock" aria-label="Menú de la aplicación" style={{'--dock-columns':navigation.length+1}}>
      {navItems('dock-section')}
      {!participant&&<button className="dock-launcher" aria-haspopup="dialog" aria-expanded={menu} onClick={()=>setMenu(true)}><LayoutGrid size={21}/>Aplicaciones</button>}
    </nav>}
    {entityStack.length>0&&<EntityDetails w={w} coreLookup={connected&&!participant&&!guestTableId?inspectCore:undefined} role={role} memberId={memberId} stack={entityStack} onOpen={showEntity} onBack={()=>setEntityStack(s=>s.slice(0,-1))} onClose={()=>setEntityStack([])} onMap={participant?undefined:id=>{setEntityStack([]);changeRole('ops',id);}}/>}
    {showTours&&<div className="overlay" onClick={()=>setShowTours(false)}>
      <section className="card dialog" role="dialog" aria-modal="true" aria-label="Elegir recorrido" onClick={event=>event.stopPropagation()}>
        <header className="card-head"><h2>Recorridos guiados</h2><button className="icon" aria-label="Cerrar recorridos" onClick={()=>setShowTours(false)}><X size={18}/></button></header>
        <div className="site-info">{Object.entries(tours).map(([id,item])=><button className="outline"
          key={id} onClick={()=>startTour(id)}><Play size={16}/> {item.title}</button>)}</div>
      </section>
    </div>}
    {menu&&!participant&&<AppMenu role={role} onClose={()=>setMenu(false)} onChoose={id=>{changeRole(id);setMenu(false);}}/>}
    {toast&&<div role="status"  className="toast">{toast}</div>}
    {dialog&&<div className="overlay" onClick={()=>setDialog('')}><section className="card dialog" role="dialog" aria-modal="true" aria-label={dialog==='about'?'Acerca de la demo':'Actividad'} onClick={e=>e.stopPropagation()}><header className="card-head"><h2>{dialog==='about'?'Acerca de la demo':'Actividad del Modelo del Mundo'}</h2><button className="icon" aria-label="Cerrar" onClick={()=>setDialog('')}><X size={18}/></button></header>
    {dialog==='about'?<div className="site-info">{connected?<><p>La demostración se comparte entre dispositivos. {pendingCore>0?`Operaciones pendientes de enviar a Entity Core: ${pendingCore}.`:'El servidor no tiene operaciones pendientes de enviar a Entity Core.'}</p>{!participant&&<button className="outline" onClick={()=>chooseScenario(!practice)}>{practice?'Volver a la demo compartida':'Abrir escenario de prueba'}</button>}
      {practice&&!participant&&<button className="outline" onClick={()=>setDialog('reset')}>Restaurar escenario de prueba</button>}
      <button className="outline" onClick={()=>{signOut();setDialog('');}}>Cerrar sesión</button></>:<><p>El escenario se guarda en este navegador y se sincroniza entre pestañas.</p><button className="outline" onClick={()=>setDialog('reset')}>Restaurar escenario</button></>}<p>La geometría y los datos del complejo son referenciales.</p></div>:dialog==='reset'?<div className="site-info"><p>{practice?'Se restaurarán los datos operativos del escenario de prueba.':'Se borrarán los cambios de este escenario local.'}</p>
      <button className="primary" disabled={busy} onClick={restoreScenario}>Restaurar datos iniciales</button></div>:<Rows data={w.events.filter(e=>role!=='member'||(e.role==='member'&&(e.actor??'m1')===memberId)).slice(0,12)} render={e=><div className="row-main"><b>{names[e.action]||e.action}</b><small>{e.name} · {dates.format(new Date(e.at))}</small></div>}/>}</section></div>}
  </div></MemberContext.Provider></EntityContext.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
