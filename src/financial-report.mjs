export function financialResults(entities) {
  const rows=new Map();
  const rowFor=entity=>{
    const unit=entity.unit??entities[entity.site]?.unit??'';
    if(!rows.has(unit))rows.set(unit,{id:unit||'unallocated',unit,name:entities[unit]?.name??'Sin unidad asignada',
      revenue:0,expenses:0,materials:0,receivable:0,payable:0,balance:0});
    return rows.get(unit);
  };
  for(const entity of Object.values(entities)){
    if(entity.type==='entry'&&entity.account!=='Tesorería'){
      const row=rowFor(entity);
      if(['Ingresos','Por cobrar'].includes(entity.account))row.revenue+=entity.amount;
      if(entity.account==='Egresos'||(entity.account==='Por pagar'&&entity.staff))row.expenses-=entity.amount;
      if(entity.account==='Por cobrar'&&!entity.settled)row.receivable+=entity.amount;
      if(entity.account==='Por pagar'&&!entity.settled)row.payable-=entity.amount;
    }
    if(entity.type==='movement'&&entity.qty<0&&entity.cost>0&&entities[entity.source]?.type==='order'){
      rowFor(entity).materials+=entity.cost;
    }
  }
  return [...rows.values()].map(row=>({...row,balance:row.revenue-row.expenses-row.materials}))
    .sort((a,b)=>a.name.localeCompare(b.name,'es'));
}
