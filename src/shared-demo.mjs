const configured = import.meta.env.VITE_CTGC_WORKER_URL;
export const connected = Boolean(configured) && new URLSearchParams(location.search).get('demo') !== 'local';
export const practice=connected&&new URLSearchParams(location.search).get('scenario')==='practice';
const suffix=practice?':practice':'';
const keyName='ctgc-demo-access'+suffix;
const principalKeyName='ctgc-principal-access'+suffix;
const tableFromHash = /^#mesa\/([a-zA-Z0-9-]{1,80})$/;
export const guestTableId = connected ? location.hash.match(tableFromHash)?.[1] ?? '' : '';
const guestStorage = 'ctgc-table-access:'+guestTableId+suffix;
let tableKey = guestTableId ? sessionStorage.getItem(guestStorage) ?? '' : '';
let opening;
if (connected) window.addEventListener('hashchange',()=>{
  if ((location.hash.match(tableFromHash)?.[1]??'')!==guestTableId) location.reload();
});
let key = connected ? sessionStorage.getItem(keyName) ?? '' : '';

export function hasDemoKey() {
  return Boolean(key);
}

export function clearDemoKey() {
  key = '';
  sessionStorage.removeItem(keyName);
  sessionStorage.removeItem(principalKeyName);
}

async function request(path,access,command) {
  const headers = access ? {Authorization:'Bearer '+access} : {};
  if (command) headers['Content-Type'] = 'application/json';
  const url=new URL(path,configured);
  if(practice)url.searchParams.set('scenario','practice');
  const response = await fetch(url,{
    method:command?'POST':'GET',
    headers,body:command?JSON.stringify(command):undefined,
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)
  });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.error ?? 'No se pudo consultar la demostración.'),{status:response.status});
  return payload;
}

async function activate(access) {
  const result = await request('/api/demo',access);
  sessionStorage.setItem(keyName,access);
  key = access;
  return result;
}

export async function openDemo(access) {
  if (access.startsWith('invite-')) {
    const acceptance=await request('/api/demo/participants/accept',access,{});
    access=acceptance.key;
  }
  const result=await activate(access);
  sessionStorage.setItem(principalKeyName,access);
  return result;
}

async function openTable() {
  if (!opening) {
    opening = request('/api/demo/tables/'+encodeURIComponent(guestTableId)+'/session','',{})
      .then(payload=>{
        tableKey = payload.key;
        sessionStorage.setItem(guestStorage,tableKey);
        return tableKey;
      }).finally(()=>{ opening=undefined; });
  }
  return opening;
}

export async function readDemo() {
  if (!guestTableId) {
    try { return await request('/api/demo',key); }
    catch (error) {
      const primary=sessionStorage.getItem(principalKeyName);
      if (error.status!==401||!primary||primary===key) throw error;
      return activate(primary);
    }
  }
  try {
    return await request('/api/demo',tableKey||await openTable());
  } catch (error) {
    if (error.status!==401) throw error;
    tableKey='';
    sessionStorage.removeItem(guestStorage);
    return request('/api/demo',await openTable());
  }
}

export async function writeDemo(role,action,data,context,generation) {
  const id = crypto.randomUUID();
  const command = {id,role,action,data,context,generation};
  try {
    return await request('/api/demo/actions',guestTableId?tableKey:key,command);
  } catch (error) {
    if (error.status && error.status < 500) throw error;
    return request('/api/demo/actions',guestTableId?tableKey:key,command);
  }
}


export function listParticipants() {
  return request('/api/demo/participants',key);
}

export function inviteParticipant(data) {
  return request('/api/demo/participants/invite',key,data);
}

export function revokeParticipant(id) {
  return request('/api/demo/participants/revoke',key,{id});
}


export function assignParticipant(data) {
  return request('/api/demo/participants/assign',key,data);
}

export async function switchParticipant(id) {
  const session=await request('/api/demo/participants/switch',key,{id});
  return activate(session.key);
}

export function chooseScenario(usePractice) {
  const url=new URL(location.href);
  if(usePractice)url.searchParams.set('scenario','practice');
  else url.searchParams.delete('scenario');
  if(key)sessionStorage.setItem('ctgc-demo-access'+(usePractice?':practice':''),key);
  location.assign(url);
}

export function restorePractice(world) {
  return request('/api/demo/reset',key,{generation:world.generation,revision:world.revision});
}


export function inspectCore(id) {
  return request('/api/demo/core/graph/'+encodeURIComponent(id),key);
}
