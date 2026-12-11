import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {coreClient} from '../server/entity-core.mjs';
import {importReferenceTopology,referenceTopology} from '../server/core-scenario.mjs';
import {verifySimulatedNucleo} from '../server/nucleo-check.mjs';

const origin=new URL(process.env.CTGC_TEST_ORIGIN);
assert.equal(origin.hostname,'127.0.0.1');
const tokens={operator:process.env.CTGC_TEST_OPERATOR,reader:process.env.CTGC_TEST_READER,other:process.env.CTGC_TEST_OTHER,nucleo:process.env.CTGC_TEST_NUCLEO};
const observedAt=new Date().toISOString();

async function request(method,path,body,expected=200,actor='operator'){
  const headers={};
  if(actor)headers.Authorization='Bearer '+tokens[actor];
  if(body)headers['Content-Type']='application/json';
  const response=await fetch(new URL(path,origin),{
    method,headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000),redirect:'error'
  });
  assert.equal(response.status,expected,method+' '+path);
  return response.json();
}

const contextStatus=await request('GET','/v1/context/status');
assert.equal(contextStatus.space,'ctgc');
assert.equal(contextStatus.enabled,false);
await request('GET','/v1/context/status',null,401,null);
await request('GET','/v1/context/entities',null,503);

if(process.argv.includes('--after-restart')){
  const entities=await request('GET','/v1/entities?limit=100');
  const camera=entities.find(e=>e.attributes.spatial_reference==='cam-tenis');
  const direction=entities.find(e=>e.attributes.name==='Dirección');
  assert.equal((await request('GET',`/v1/entities/${camera.id}`)).state.occupied,true);
  assert.ok((await request('GET',`/v1/entities/${direction.id}/graph?depth=1`)).edges.some(e=>e.type==='reports_to'));
  console.log('SQLite conservó los estados y el grafo tras reiniciar Core.');
}else{
  const ids=new Map();
  const client=coreClient({
    CTGC_ENTITY_ORIGIN:'https://127.0.0.1',CTGC_ENTITY_SPACE:'ctgc',CTGC_ENTITY_TOKEN:tokens.operator
  },async(url,options)=>{
    const response=await fetch(new URL(url.pathname+url.search,origin),options);
    if(url.pathname==='/v1/entityization'&&response.ok){
      const batch=JSON.parse(options.body);
      const result=await response.clone().json();
      batch.entities.forEach((entry,index)=>{
        if(ids.has(entry.key))assert.equal(result.entities[index],ids.get(entry.key));
        ids.set(entry.key,result.entities[index]);
      });
    }
    return response;
  });
  const fullTopology=referenceTopology();
  const originalSites=new Set(['hoyo','snack','tenis','piscina','golf','hipica','establos','salon','entrada']);
  const legacyTopology={...fullTopology,relations:fullTopology.relations.filter(edge=>
    edge.source.namespace!=='ctgc:site'||edge.type!=='operated_by'||originalSites.has(edge.source.key))};
  assert.deepEqual(await importReferenceTopology(client,'ctgc',legacyTopology),{entities:53,relations:37});
  const first=await importReferenceTopology(client,'ctgc');
  assert.deepEqual(first,{entities:53,relations:52});
  assert.deepEqual(await importReferenceTopology(client,'ctgc'),first);
  await request('POST','/v1/entityization',{request_id:randomUUID(),source:'ctgc-test',entities:[]},403,'reader');
  const camera=ids.get('cam-tenis');
  await request('GET',`/v1/entities/${camera}`,null,404,'other');
  const indoor=ids.get('cubierta');
  assert.ok((await client.graph(indoor)).edges.some(edge=>edge.source_id===indoor&&
    edge.target_id===ids.get('tennis-team')&&edge.type==='operated_by'));
  await request('PUT','/v1/integrations/connectors/ctgc-demo',{
    connector_id:'ctgc-demo',version:'1',protocols:['simulation'],input_event_types:['occupancy']
  });
  await request('PUT','/v1/integrations/connectors/ctgc-demo/mappings/occupancy',{
    entities:{estimate:{namespace:'ctgc:estimate',type:'OccupancyEstimate',key_path:'payload.zone',
      state:{count:'payload.count'}}}
  });
  const observation={
    observation_id:randomUUID(),site_id:'ctgc',source_id:camera,observed_at:observedAt,type:'occupancy',
    payload:{zone:'tenis',count:7},provenance:{connector_id:'ctgc-demo',model_version:'1',simulated:true}
  };
  const observed=await request('POST','/v1/integrations/observations',observation);
  const estimate=await request('GET',`/v1/entities/${observed.entityization.entities[0]}`);
  assert.equal(estimate.state.count,7);
  assert.equal((await request('POST','/v1/integrations/observations',observation)).duplicate,true);
  const capability=await request('POST',`/v1/entities/${camera}/capabilities`,{
    operation:'simulation.set_state',description:'Estado simulado de ocupación CTGC',required_permission:'simulate:write'
  },201);
  await request('PUT',`/v1/integrations/capabilities/${capability.id}/binding`,{
    adapter:'simulated',descriptor:{
      capability_id:capability.id,canonical_id:capability.operation,resource_id:camera,category:'ctgc',
      modality:'action',input_schema:{type:'object',required:['key','value'],properties:{value:{type:'boolean'}}},
      output_schema:{type:'object'},semantics:'Verifica un cambio simulado',permission:'simulate:write',
      provenance:{source:'ctgc-integration-test'}
    }
  });
  const invocation={request_id:randomUUID(),capability_id:capability.id,inputs:{key:'occupied',value:true}};
  const invoked=await request('POST','/v1/integrations/invocations',invocation);
  assert.equal(invoked.status,'verified');
  assert.equal(invoked.simulated,true);
  assert.deepEqual(await request('POST','/v1/integrations/invocations',invocation),invoked);
  assert.equal((await request('GET',`/v1/entities/${camera}`)).state.occupied,true);
  const verification=await verifySimulatedNucleo({
    CTGC_ENTITY_ORIGIN:'https://127.0.0.1',CTGC_ENTITY_SPACE:'ctgc',
    CTGC_ENTITY_TOKEN:tokens.operator,CTGC_ENTITY_NUCLEO_TOKEN:tokens.nucleo
  },(url,options)=>fetch(new URL(url.pathname+url.search,origin),options));
  assert.deepEqual(verification,{observation:true,invocation:true,simulated:true});
  console.log('Core real sin Scorpio: autenticación, aislamiento, 53 entidades, 52 relaciones, observación y capacidad simulada, con reintentos idempotentes.');
}
