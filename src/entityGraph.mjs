import { list } from './world.mjs';

export const entityTypes = {
  organization:'Organización', site:'Instalación', camera:'Cámara', sensor:'Sensor', asset:'Activo', assetLog:'Registro de revisión',
  task:'Tarea', observation:'Observación', notice:'Aviso', access:'Registro de acceso', invite:'Invitación',
  reservation:'Reserva', event:'Evento', eventRequest:'Solicitud de evento', table:'Mesa', dish:'Plato', order:'Pedido',
  service:'Solicitud de servicio', stock:'Insumo', movement:'Movimiento de inventario',
  entry:'Movimiento contable', receipt:'Recibo', close:'Cierre', budget:'Presupuesto',
  member:'Socio', family:'Familia', tee:'Salida de golf', teeInvite:'Invitación de golf', dining:'Reserva gastronómica', staff:'Empleado', shift:'Turno', supplier:'Proveedor', purchase:'Orden de compra', transfer:'Traslado de existencias',
  document:'Documento', academy:'Academia', agreement:'Convenio', session:'Actividad deportiva', enrollment:'Inscripción', review:'Reseña'
};

const fields = {
  site:'Instalación', parent:'Unidad superior', unit:'Unidad operativa', familyId:'Familia', bookedBy:'Solicitante', tee:'Salida de golf', dining:'Reserva gastronómica', source:'Origen', assignee:'Responsable', observation:'Observación', task:'Intervención', request:'Solicitud de evento',
  invite:'Invitación', event:'Evento', session:'Actividad deportiva', table:'Mesa', order:'Pedido',
  member:'Socio', family:'Familia', tee:'Salida de golf', teeInvite:'Invitación de golf', dining:'Reserva gastronómica', staff:'Empleado', stock:'Insumo', targetStock:'Existencia de destino', supplier:'Proveedor', budget:'Presupuesto',
  closed:'Cierre contable', settled:'Liquidación', dish:'Plato de catering', asset:'Activo', purchase:'Orden de compra'
};

export function canInspect(entity,role,memberId='m1') {
  if(!entity)return false;
  if(role!=='member')return true;
  if(['site','dish','academy','event','agreement','session'].includes(entity.type))return true;
  if(entity.type==='member')return entity.id===memberId;
  return ['order','reservation','invite','enrollment','review','tee','teeInvite','dining','notice','eventRequest'].includes(entity.type)&&(entity.member===memberId||entity.bookedBy===memberId);
}

export function relations(world,id,role,memberId) {
  const selected=world.entities[id];
  if(!canInspect(selected,role,memberId))return [];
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
    if(other===id||seen.has(other)||!canInspect(entity,role,memberId))return;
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
