import {appendFileSync,readFileSync} from 'node:fs';

const records = readFileSync(process.env.WRANGLER_OUTPUT_FILE_PATH,'utf8').trim().split('\n').map(line=>JSON.parse(line));
const host = records.findLast(record=>record.type==='deploy')?.targets?.find(target=>
  /^(?:https:\/\/)?ctgc-demo-api\.[a-z0-9-]+\.workers\.dev\/?$/.test(target));
if (!host) throw new Error('Cloudflare no informó un dominio workers.dev para CTGC.');
const origin = new URL(host.startsWith('https://')?host:'https://'+host).origin;
if (origin!=='https://ctgc-demo-api.drbrownlabs.workers.dev') throw new Error('Cloudflare devolvió un origen fuera de la cuenta de desarrollo esperada.');
const request = (path,options)=>fetch(new URL(path,origin),{
  ...options,redirect:'error',signal:AbortSignal.timeout(15000)
});
if ((await request('/api/demo')).status!==401) throw new Error('El Worker debía exigir autenticación.');
const response = await request('/api/demo/core',{headers:{Authorization:'Bearer '+process.env.CTGC_DEMO_KEY}});
if (!response.ok || (await response.json()).space!=='ctgc') throw new Error('El Worker publicado no confirmó el espacio ctgc.');
console.log('Worker publicado y autenticado contra Entity Core:',origin);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,`worker_url=${origin}\n`);
