import {createHash} from 'node:crypto';
import {seed} from '../src/world.mjs';

// Import the reference topology only. Operational records belong to the future domain API.
const types={organization:'Organization',site:'Place',camera:'Camera',sensor:'Sensor',asset:'Resource',table:'Resource'};

export function referenceTopology(){
  const world=seed();
  const source=Object.values(world.entities).filter(e=>Object.hasOwn(types,e.type));
  const refs=new Map(source.map(e=>[e.id,{namespace:'ctgc:'+e.type,key:e.id}]));
  const entities=source.map(e=>({
    ...refs.get(e.id),type:types[e.type],attributes:{
      name:e.name,
      provenance:'CTGC · geometría y datos referenciales',
      ...(e.category?{category:e.category}:{}),
      ...(['site','camera','sensor','asset','table'].includes(e.type)?{spatial_reference:e.id}:{})
    }
  }));
  const relations=source.flatMap(e=>[
    [e.parent,'reports_to'],
    [e.unit,'operated_by'],
    [e.site,'located_in']
  ].filter(([id])=>refs.has(id)).map(([id,type])=>({
    source:refs.get(e.id),target:refs.get(id),type
  })));
  return {entities,relations};
}

function batchId(batch,space){
  const hex=createHash('sha256').update(JSON.stringify({space,...batch})).digest('hex');
  return [hex.slice(0,8),hex.slice(8,12),'5'+hex.slice(13,16),'8'+hex.slice(17,20),hex.slice(20,32)].join('-');
}

export function referenceBatches(topology,space){
  const pages=[];
  for(const field of ['entities','relations']){
    for(let start=0;start<topology[field].length;start+=16){
      const packet={entities:[],relations:[],[field]:topology[field].slice(start,start+16)};
      const index=pages.length;
      pages.push({
        request_id:batchId(packet,space),
        source:'ctgc-reference-topology',
        evidence_kind:'asserted',
        provenance:{sequence:index},
        ...packet
      });
    }
  }
  return pages;
}

export async function importReferenceTopology(client,space,topology=referenceTopology()){
  const refs=new Map();
  await client.verifySpace();
  for(const batch of referenceBatches(topology,space)){
    const result=await client.entityize(batch);
    batch.entities.forEach((entity,i)=>refs.set(entity.key,result.entities[i]));
  }
  const root=refs.get('ctgc');
  const director=refs.get('direction');
  if(!root||!director)throw new Error('Core no confirmó los identificadores de CTGC y Dirección.');
  const graph=await client.graph(director);
  if(!Array.isArray(graph.edges)||!graph.edges.some(edge=>edge.source_id===director&&edge.target_id===root&&edge.type==='reports_to')){
    throw new Error('Core aún no devuelve la relación Dirección → CTGC.');
  }
  return {entities:topology.entities.length,relations:topology.relations.length};
}
