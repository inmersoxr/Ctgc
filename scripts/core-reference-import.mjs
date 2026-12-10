import {coreClient} from '../server/entity-core.mjs';
import {importReferenceTopology,referenceTopology} from '../server/core-scenario.mjs';

try{
  const flags=process.argv.slice(2);
  const topology=referenceTopology();
  if(!flags.length)console.log(JSON.stringify(topology,null,2));
  else if(flags.length===1&&flags[0]==='--apply'){
    const result=await importReferenceTopology(coreClient(process.env),process.env.CTGC_ENTITY_SPACE,topology);
    console.log('Topología referencial registrada y relación de Dirección verificada:',result);
  }else throw new Error('Usa el comando sin argumentos para inspeccionar los datos o --apply para registrar la topología.');
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}
