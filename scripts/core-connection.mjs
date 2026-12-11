import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';

const origin='https://ctgc-demo-api.drbrownlabs.workers.dev';
const headers={Authorization:'Bearer '+process.env.CTGC_DEMO_KEY};
async function read(path){
  return fetch(new URL(path,origin),{headers,redirect:'error',signal:AbortSignal.timeout(12000)});
}
for(let attempt=0;attempt<12;attempt++){
  const state=await read('/api/demo');
  assert.equal(state.status,200,'El almacenamiento compartido de CTGC debe estar disponible.');
  const {corePending}=await state.json();
  const core=await read('/api/demo/core');
  console.log(JSON.stringify({attempt:attempt+1,worker:state.status,core:core.status,corePending}));
  if(core.ok){
    const result=await core.json();
    assert.equal(result.space,'ctgc');
    assert.equal(result.connected,true);
    console.log('Entity Core está autenticado desde el Worker de CTGC.');
    process.exit(0);
  }
  assert.equal(core.status,503);
  await core.body?.cancel();
  if(attempt<11)await delay(10000);
}
throw new Error('El Worker de CTGC responde, pero el Core local aún no confirmó un túnel disponible.');
