// Server-only transport, based on the Entity contract used by CONECTA.
export function coreClient(env,fetcher=fetch) {
  const {CTGC_ENTITY_ORIGIN,CTGC_ENTITY_TOKEN,CTGC_ENTITY_SPACE}=env;
  if(!CTGC_ENTITY_ORIGIN||!CTGC_ENTITY_TOKEN||!CTGC_ENTITY_SPACE){
    throw new Error('Configura CTGC_ENTITY_ORIGIN, CTGC_ENTITY_TOKEN y CTGC_ENTITY_SPACE en el entorno seguro del servidor.');
  }
  const origin=new URL(CTGC_ENTITY_ORIGIN);
  if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash){
    throw new Error('El endpoint de Core debe ser un origen HTTPS sin credenciales ni ruta.');
  }
  async function request(path,body){
    const response=await fetcher(new URL(path,origin),{
      method:body?'POST':'GET',
      headers:{Authorization:'Bearer '+CTGC_ENTITY_TOKEN,...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined,
      signal:AbortSignal.timeout(8000),
      redirect:'error'
    });
    if(!response.ok)throw new Error('Core respondió HTTP '+response.status+'.');
    return response.json();
  }
  let check;
  const verifySpace=()=>{
    check??=request('/v1/context/status').then(({space})=>{
      if(space!==CTGC_ENTITY_SPACE)throw new Error('La credencial resuelve a un espacio distinto al configurado para CTGC.');
    }).catch(error=>{check=undefined;throw error;});
    return check;
  };
  return {
    verifySpace,
    async entityize(batch){
      await verifySpace();
      const result=await request('/v1/entityization',batch);
      for(const field of ['entities','relations']){
        if(!Array.isArray(result[field])||result[field].length!==batch[field].length||result[field].some(id=>typeof id!=='string'||!id)){
          throw new Error('Core devolvió una confirmación incompleta de la entidadización.');
        }
      }
      return result;
    },
    async graph(id){
      await verifySpace();
      return request('/v1/entities/'+encodeURIComponent(id)+'/graph?depth=1');
    },
    async readEntity(id){
      await verifySpace();
      return request('/v1/entities/'+encodeURIComponent(id));
    }
  };
}
