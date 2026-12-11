import {appendFileSync,readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';

const records = readFileSync(process.env.WRANGLER_OUTPUT_FILE_PATH,'utf8').trim().split('\n').map(line=>JSON.parse(line));
const host = records.findLast(record=>record.type==='deploy')?.targets?.find(target=>
  /^(?:https:\/\/)?ctgc-demo-api\.[a-z0-9-]+\.workers\.dev\/?$/.test(target));
if (!host) throw new Error('Cloudflare no informó un dominio workers.dev para CTGC.');
const origin = new URL(host.startsWith('https://')?host:'https://'+host).origin;
if (origin!=='https://ctgc-demo-api.drbrownlabs.workers.dev') throw new Error('Cloudflare devolvió un origen fuera de la cuenta de desarrollo esperada.');
const request = (path,options)=>fetch(new URL(path,origin),{
  ...options,redirect:'error',signal:AbortSignal.timeout(15000)
});
async function waitForStatus(path,expected,options) {
  let state = 'sin respuesta';
  for (let attempt=0;attempt<10;attempt++) {
    const response = await request(path,options).catch(()=>null);
    if (response?.status===expected) return response;
    state = response ? 'HTTP '+response.status : 'sin respuesta';
    await response?.body?.cancel();
    if (response && ![404,425,429].includes(response.status) && response.status<500) break;
    if (attempt<9) await delay(3000);
  }
  throw new Error(`El Worker devolvió ${state} en ${path}. Se esperaba HTTP ${expected}.`);
}

const unauthenticated = await waitForStatus('/api/demo',401);
await unauthenticated.body?.cancel();
const options={headers:{Authorization:'Bearer '+process.env.CTGC_DEMO_KEY}};
const response = await waitForStatus('/api/demo',200,options);
const {world,corePending} = await response.json();
if (!Number.isSafeInteger(world?.revision)||!world.entities?.ctgc||!Number.isSafeInteger(corePending)||corePending<0){
  throw new Error('El Worker no devolvió el estado persistente de CTGC.');
}
console.log('Worker de CTGC publicado y autenticado:',origin);
try {
  const upstream = await request('/api/demo/core',options);
  const health = await upstream.json().catch(()=>null);
  if(upstream.ok&&health?.space==='ctgc'&&health.connected===true)console.log('Sincronización con Entity Core disponible.');
  else console.log('Entity Core no está disponible para sincronizar. La demo compartida sigue operativa y conserva la cola.');
} catch {
  console.log('La comprobación de Entity Core superó el tiempo de espera. La demo compartida sigue operativa.');
}
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,`worker_url=${origin}\n`);
