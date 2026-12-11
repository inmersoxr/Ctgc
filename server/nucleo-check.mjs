import {coreClient} from './entity-core.mjs';

const sourceId = 'ctgc-temporary-observer';
const connector = 'ctgc-demo';
const operation = 'simulation.set_state';
const sourcePath = '/v1/entities/'+sourceId;
const attributes = {name:'Verificación de observaciones CTGC',provenance:'ctgc-nucleo-verification',simulated:true};

export async function verifySimulatedNucleo(env,fetcher=fetch) {
  const token = env.CTGC_ENTITY_NUCLEO_TOKEN;
  if (!token) throw new Error('No está configurada la credencial del Núcleo para este espacio.');
  if (env.CTGC_ENTITY_SPACE!=='ctgc') throw new Error('La verificación está reservada al espacio ctgc.');
  await coreClient(env,fetcher).verifySpace();
  const origin = new URL(env.CTGC_ENTITY_ORIGIN);
  async function send(method,path,body,status=200) {
    const response = await fetcher(new URL(path,origin),{
      method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(8000)
    });
    if (![status].flat().includes(response.status)) throw new Error(`Core devolvió HTTP ${response.status} en ${method} ${path}.`);
    return response.json();
  }

  await send('POST','/v1/entities',{id:sourceId,type:'SimulatedObservationSource',attributes},[201,409]);
  const fixture = await send('GET',sourcePath);
  if (fixture.type!=='SimulatedObservationSource'||fixture.attributes.provenance!==attributes.provenance) {
    throw new Error('La identidad de la fuente ya está ocupada por una entidad ajena a la prueba.');
  }
  await send('PUT','/v1/integrations/connectors/'+connector,{
    connector_id:connector,version:'1',protocols:['simulation'],input_event_types:['occupancy']
  });
  await send('PUT','/v1/integrations/connectors/'+connector+'/mappings/occupancy',{
    entities:{estimate:{namespace:'ctgc:estimate',type:'OccupancyEstimate',key_path:'payload.zone',
      state:{count:'payload.count'}}}
  });
  const observation = {
    observation_id:crypto.randomUUID(),site_id:'ctgc',source_id:sourceId,
    observed_at:new Date().toISOString(),type:'occupancy',zone_id:sourceId,
    confidence:0.91,payload:{zone:sourceId,count:7},
    provenance:{connector_id:connector,model_version:'ctgc-demo-v1',simulated:true}
  };
  const ingestion = await send('POST','/v1/integrations/observations',observation);
  const estimateId = ingestion.entityization?.entities?.[0];
  if (!estimateId) throw new Error('Core no confirmó la entidadización de la observación.');
  const estimate = await send('GET','/v1/entities/'+encodeURIComponent(estimateId));
  const {observation:saved} = await send('GET','/v1/integrations/observations/'+observation.observation_id);
  const duplicate = await send('POST','/v1/integrations/observations',observation);
  if (estimate.state.count!==7 || saved.source_id!==sourceId || saved.provenance?.simulated!==true || !duplicate.duplicate) {
    throw new Error('La observación, su procedencia o el acuse de reintento no coinciden.');
  }

  const path = sourcePath+'/capabilities';
  await send('POST',path,{operation,description:'Confirmación simulada del verificador CTGC',required_permission:'simulate:write'},[201,409]);
  const capability = (await send('GET',path)).find(item=>item.operation===operation&&item.required_permission==='simulate:write');
  if (!capability) throw new Error('El Núcleo no devolvió la capacidad de simulación.');
  await send('PUT','/v1/integrations/capabilities/'+capability.id+'/binding',{
    adapter:'simulated',descriptor:{
      capability_id:capability.id,canonical_id:operation,resource_id:sourceId,category:'ctgc',
      modality:'action',input_schema:{
        type:'object',required:['key','value'],additionalProperties:false,
        properties:{key:{const:'verification'},value:{type:'string'}}
      },
      output_schema:{type:'object'},semantics:'Verifica un cambio simulado en la fuente de prueba.',
      permission:'simulate:write',provenance:{source:attributes.provenance}
    }
  });
  const marker = crypto.randomUUID();
  const invocation = {request_id:crypto.randomUUID(),capability_id:capability.id,inputs:{key:'verification',value:marker}};
  const result = await send('POST','/v1/integrations/invocations',invocation);
  const retry = await send('POST','/v1/integrations/invocations',invocation);
  const readback = await send('GET',sourcePath);
  if (result.status!=='verified'||result.simulated!==true||retry.status!=='verified'||readback.state.verification!==marker) {
    throw new Error('La invocación simulada no produjo la lectura esperada.');
  }
  return {observation:true,invocation:true,simulated:true};
}
