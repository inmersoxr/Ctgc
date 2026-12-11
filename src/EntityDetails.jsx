import React,{useEffect,useRef,useState} from 'react';
import {ArrowLeft, ChevronRight, Clock3, Link2, MapPin, X} from 'lucide-react';
import {canInspect,entityTypes,relations,spatialAnchor} from './entityGraph.mjs';
import {money,roles,taskExpenses} from './world.mjs';

const date=new Intl.DateTimeFormat('es-EC',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Guayaquil'});
export function RelationshipList({w,id,role,onOpen,memberId}) {
  const links=relations(w,id,role,memberId);
  const groups=Map.groupBy(links,x=>x.entity.type);

  return <div className="entity-relations">
    {links.length===0&&<p className="empty">Sin registros relacionados disponibles.</p>}
    {Array.from(groups,([type,items])=><section key={type}>
      <h3>{entityTypes[type]??type} <span>{items.length}</span></h3>
      {items.map(({entity,via})=><button className="relation-link" type="button" key={entity.id} onClick={()=>onOpen(entity.id)}>
        <Link2 size={16}/><span><b>{entity.name}</b><small>{entity.state??via}</small></span><ChevronRight size={16}/>
      </button>)}
    </section>)}
  </div>;
}

export default function EntityDetails({w,role,memberId,stack,onOpen,onBack,onClose,onMap,coreLookup}) {
  const ref=useRef(null);
  const id=stack.at(-1);
  const entity=w.entities[id];
  const [reading,setReading]=useState(null);
  const readCore=async()=>{
    setReading({id,pending:true});
    try{
      const proof=await coreLookup(id);
      setReading(current=>current?.id===id?{id,proof}:current);
    }catch(error){
      setReading(current=>current?.id===id?{id,error:error.message}:current);
    }
  };
  const status=reading?.id===id?reading:null;
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    return ()=>{if(dialog.open)dialog.close();};
  },[]);
  const visible=canInspect(entity,role,memberId);
  const where=spatialAnchor(w,id);
  const history=w.events.filter(e=>e.subject===id&&(role!=='member'||(e.role==='member'&&(e.actor??'m1')===memberId)));
  const recordedExpenses=entity?.type==='task'?entity.recordedExpenses??taskExpenses(w).get(id):undefined;
  const details=visible&&[
    ['Estado',entity.state],['Área',entity.category],['Capacidad referencial',entity.capacity],
    ['Cargo',entity.position],
    ['Cantidad',entity.qty],['Importe',entity.amount!=null?money(entity.amount):null],
    ['Egresos de la intervención',recordedExpenses!=null?money(recordedExpenses):null],
    ['Inicio',Number.isFinite(entity.start)?date.format(entity.start):null],
    ['Fin',Number.isFinite(entity.end)?date.format(entity.end):null],
    ['Entrada registrada',entity.checkInAt?date.format(new Date(entity.checkInAt)):null],
    ['Salida registrada',entity.checkOutAt?date.format(new Date(entity.checkOutAt)):null],
    ['Cobertura',entity.coverage],['Orientación',entity.direction],['Lectura',entity.value],
    ['Confianza simulada',entity.confidence!=null?new Intl.NumberFormat('es-EC',{style:'percent'}).format(entity.confidence):null],
    ['Fecha de registro',entity.at?date.format(new Date(entity.at)):null]
  ].filter(([,value])=>value!=null);
  return <dialog className="launcher entity-dialog" ref={ref} aria-labelledby="entity-title" onCancel={e=>{e.preventDefault();onClose();}}>
    <header className="launcher-header">
      {stack.length>1?<button className="icon" aria-label="Volver a la ficha anterior" onClick={onBack}><ArrowLeft size={19}/></button>:<span className="launcher-symbol"><Link2 size={21}/></span>}
      <div><small>{visible?entityTypes[entity.type]:'Modelo del Mundo'}</small><h2 id="entity-title">{visible?entity.name:'Registro no disponible'}</h2></div>
      <button className="icon" aria-label="Cerrar ficha de entidad" onClick={onClose} autoFocus><X size={19}/></button>
    </header>
    {visible&&<div className="entity-body">
      <dl>{details.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      {where&&onMap&&role!=='member'&&<button className="outline" onClick={()=>onMap(where)}><MapPin size={16}/> Localizar en 3D</button>}
      <h3>Entidades relacionadas</h3>
      <RelationshipList {...{w,id,role,onOpen,memberId}}/>
      {coreLookup&&<div className="site-info">
        <button className="outline" disabled={status?.pending} onClick={readCore}>Comprobar en Entity Core</button>
        {status?.error&&<p role="status">{status.error}</p>}
        {status?.proof&&<div aria-live="polite"><small>Confirmada por Core · {date.format(new Date(status.proof.confirmedAt))}</small>
          {status.proof.locationPending&&<p>Hay un cambio de ubicación pendiente de sincronizar.</p>}
          <ul>{status.proof.relationships.map((edge,index)=><li key={index}>
            {edge.type} · {edge.name}{edge.location&&<> · <strong>{edge.location}</strong></>}
          </li>)}</ul>
        </div>}
      </div>}
      <h3><Clock3 size={16}/> Historial</h3>
      {history.length?<ol className="entity-history">{history.map(e=><li key={e.id}><b>{e.action}</b><span>{roles[e.role]} · {date.format(new Date(e.at))}</span></li>)}</ol>:<p className="empty">Sin actividad registrada para esta entidad.</p>}
    </div>}
  </dialog>;
}
