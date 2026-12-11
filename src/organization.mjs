export const organizationUnits=[
  ['ctgc','Cuenca Tenis & Golf Club',null,'Institución'],
  ['direction','Dirección','ctgc','Departamento'],
  ['community','Membresías','ctgc','Departamento'],
  ['personnel','Recursos Humanos','ctgc','Departamento'],
  ['gastronomy','Gastronomía','ctgc','Departamento'],
  ['finance-unit','Finanzas y Compras','ctgc','Departamento'],
  ['physical','Operaciones e infraestructura','ctgc','Departamento'],
  ['spatial-unit','Seguridad y Spatial Intelligence','ctgc','Departamento'],
  ['sports-unit','Deportes','ctgc','Departamento'],
  ['golf-team','Golf','sports-unit','Unidad'],
  ['tennis-team','Tenis','sports-unit','Unidad'],
  ['riding-team','Hípica','sports-unit','Unidad'],
  ['swim-team','Natación','sports-unit','Unidad'],
  ['events-team','Eventos','ctgc','Departamento'],
  ['restaurant-hoyo','Hoyo 19','gastronomy','Establecimiento'],
  ['restaurant-snack','Snack Bar de Tenis','gastronomy','Establecimiento']
];

export const siteUnits={
  hoyo:'restaurant-hoyo',snack:'restaurant-snack',tenis:'tennis-team',
  piscina:'swim-team',golf:'golf-team',hipica:'riding-team',establos:'riding-team',salon:'events-team',entrada:'spatial-unit'
};

export function addOrganizationSeed(entities){
  for(const [id,name,parent,category] of organizationUnits)entities[id]??={id,name,parent,category,type:'organization'};
  const coach='coach-tenis';
  entities[coach]??={id:coach,type:'staff',name:'Daniela Vintimilla',department:'Deportes',
    unit:'tennis-team',shift:'08:00 – 16:00',state:'Programado'};
  for(const [id,unit] of Object.entries(siteUnits)){
    if(entities[id])entities[id].unit??=unit;
  }
}

export function containsOrganization(entities,current,unit) {
  const visited=new Set();
  while(current&&!visited.has(current)&&entities[current]?.type==='organization'){
    if(current===unit)return true;
    visited.add(current);
    current=entities[current].parent;
  }
  return false;
}

export function entityWithinOrganization(entities,entity,unit) {
  if(entity?.type==='receipt')entity=entities[entity.order];
  if(!entity)return false;
  const parent=entity.type==='organization'?entity.id:entity.unit??entities[entity.site]?.unit;
  return containsOrganization(entities,parent,unit);
}
