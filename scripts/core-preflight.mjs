// Uses the read-only context endpoint consumed by CONECTA's server-side Entity client.
const {CTGC_ENTITY_ORIGIN,CTGC_ENTITY_TOKEN,CTGC_ENTITY_SPACE}=process.env;

async function run() {
  if(!CTGC_ENTITY_ORIGIN||!CTGC_ENTITY_TOKEN||!CTGC_ENTITY_SPACE){
    throw new Error('Configura CTGC_ENTITY_ORIGIN, CTGC_ENTITY_TOKEN y CTGC_ENTITY_SPACE en el entorno seguro del servidor.');
  }
  const origin=new URL(CTGC_ENTITY_ORIGIN);
  if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash){
    throw new Error('El endpoint de Core debe ser un origen HTTPS sin credenciales ni ruta.');
  }
  const response=await fetch(new URL('/v1/context/status',origin),{
    headers:{Authorization:'Bearer '+CTGC_ENTITY_TOKEN},
    signal:AbortSignal.timeout(8000),
    redirect:'error'
  });
  if(!response.ok)throw new Error('Core respondió HTTP '+response.status+'.');
  const {space}=await response.json();
  if(space!==CTGC_ENTITY_SPACE)throw new Error('La credencial resuelve a un espacio distinto al configurado para CTGC.');
  console.log('Core respondió y la credencial corresponde al espacio CTGC configurado.');
}

run().catch(error=>{
  console.error(error.message);
  process.exitCode=1;
});
