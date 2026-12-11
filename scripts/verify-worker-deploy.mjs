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
const response = await waitForStatus('/api/demo/core',200,{
  headers:{Authorization:'Bearer '+process.env.CTGC_DEMO_KEY}
});
const {space,connected} = await response.json();
if (space!=='ctgc' || connected!==true) throw new Error('El Worker publicado no confirmó el espacio ctgc.');
console.log('Worker publicado y autenticado contra Entity Core:',origin);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,`worker_url=${origin}\n`);
