import {coreClient} from '../server/entity-core.mjs';

try{
  await coreClient(process.env).verifySpace();
  console.log('Core respondió y la credencial corresponde al espacio CTGC configurado.');
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}
