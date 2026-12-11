import {appendFileSync} from 'node:fs';

const supportedOrigin = 'https://ctgc-demo-api.drbrownlabs.workers.dev';
const {CTGC_RELEASE_ORIGIN,GH_TOKEN,GITHUB_API_URL,GITHUB_REPOSITORY,GITHUB_OUTPUT,GITHUB_SHA} = process.env;
const environment = 'ctgc-cloudflare';

async function github(path,query) {
  const url = new URL(`/repos/${GITHUB_REPOSITORY}/${path}`, GITHUB_API_URL);
  url.search = new URLSearchParams(query);
  const response = await fetch(url,{
    headers:{Authorization:'Bearer '+GH_TOKEN,Accept:'application/vnd.github+json'},
    redirect:'error',signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error(`GitHub respondió HTTP ${response.status} al consultar los despliegues de CTGC.`);
  return response.json();
}

async function lastWorker() {
  let page = 1;
  while (true) {
    const deployments = await github('deployments',{environment,per_page:'25',page:String(page)});
    for (const deployment of deployments) {
      // Pages continues pointing to the last verified release if a later deploy fails.
      const statuses = await github(`deployments/${deployment.id}/statuses`,{per_page:'10'});
      if (statuses.some(({state,environment_url})=>state==='success'&&environment_url===supportedOrigin)) {
        return {origin:supportedOrigin,revision:deployment.sha};
      }
    }
    if (deployments.length<25) return {origin:'',revision:null};
    page++;
  }
}

if (CTGC_RELEASE_ORIGIN && CTGC_RELEASE_ORIGIN!==supportedOrigin) {
  throw new Error('El origen del Worker no corresponde a CTGC en la cuenta de desarrollo.');
}
const {origin,revision} = CTGC_RELEASE_ORIGIN
  ? {origin:CTGC_RELEASE_ORIGIN,revision:GITHUB_SHA} : await lastWorker();
const compatible = !origin || revision===GITHUB_SHA;
appendFileSync(GITHUB_OUTPUT,`origin=${origin}\npublish=${compatible}\n`);
if (!compatible) console.log('Pages conserva la versión publicada hasta verificar un Worker de esta revisión.');
else console.log(origin ? 'Pages usará el Worker de CTGC verificado.' : 'Pages conservará la demo local hasta el primer despliegue verificado.');
