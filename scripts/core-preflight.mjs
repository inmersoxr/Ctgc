import {coreClient} from '../server/entity-core.mjs';

try{
  await coreClient(process.env).verifySpace();
  console.log('Core respondió y la credencial corresponde al espacio CTGC configurado.');
}catch(error){
  const code=error.cause?.code;
  console.error(/^[A-Z0-9_]+$/.test(code??'')?`No se pudo alcanzar Entity Core (${code}).`:error.message);
  process.exitCode=1;
}
