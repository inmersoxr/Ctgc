import { list } from './world.mjs';

export const entityTypes = {
  site:'Instalación', camera:'Cámara', sensor:'Sensor', asset:'Activo',
  task:'Tarea', observation:'Observación', access:'Registro de acceso', invite:'Invitación',
  reservation:'Reserva', event:'Evento', table:'Mesa', dish:'Plato', order:'Pedido',
  service:'Solicitud de servicio', stock:'Insumo', movement:'Movimiento de inventario',
  entry:'Movimiento contable', receipt:'Recibo', close:'Cierre', budget:'Presupuesto',
  member:'Socio', staff:'Empleado', supplier:'Proveedor', purchase:'Orden de compra',
  document:'Documento', academy:'Academia', agreement:'Convenio', session:'Actividad deportiva', enrollment:'Inscripción', review:'Reseña'
};

const fields = {
  site:'Instalación', source:'Origen', assignee:'Responsable', observation:'Observación',
  invite:'Invitación', event:'Evento', session:'Actividad deportiva', table:'Mesa', order:'Pedido',
  member:'Socio', staff:'Empleado', stock:'Insumo', supplier:'Proveedor', budget:'Presupuesto',
  closed:'Cierre contable', settled:'Liquidación', dish:'Plato de catering', asset:'Activo', purchase:'Orden de compra'
};

export function canInspect(entity,role) {
  if(!entity)return false;
  if(role!=='member')return true;
  if(['site','dish','academy','event','agreement','reservation','invite','session','enrollment','review'].includes(entity.type))return true;
  if(entity.type==='member')return entity.id==='m1';
  return entity.type==='order'&&entity.member==='m1';
}

export function relations(world,id,role) {
  const selected=world.entities[id];
  if(!canInspect(selected,role))return [];
  const edges=[];
  const targets=(entity)=>{
    const links=Object.entries(fields).map(([field,label])=>[entity[field],label]);
    for(const ingredient of Object.keys(entity.recipe??{}))links.push([ingredient,'Ingrediente']);
    for(const line of entity.lines??[])links.push([line.dish,'Plato']);
    return links;
  };
  const seen=new Set();
  const add=(other,via)=>{
    const entity=world.entities[other];
    if(other===id||seen.has(other)||!canInspect(entity,role))return;
    seen.add(other);
    edges.push({entity,via});
  };
  for(const [other,label] of targets(selected))add(other,label);
  for(const entity of Object.values(world.entities)){
    for(const [other,label] of targets(entity))if(other===id)add(entity.id,label);
  }
  return edges;
}

export function spatialAnchor(world,id) {
  const entity=world.entities[id];
  if(['site','camera','sensor','asset','table'].includes(entity?.type))return id;
  return entity?.site??world.entities[entity?.source]?.site??list(world,'access').find(e=>e.invite===id)?.site;
}
