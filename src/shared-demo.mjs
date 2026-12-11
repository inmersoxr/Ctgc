const configured = import.meta.env.VITE_CTGC_WORKER_URL;
export const connected = Boolean(configured) && new URLSearchParams(location.search).get('demo') !== 'local';
const keyName = 'ctgc-demo-access';
let key = connected ? sessionStorage.getItem(keyName) ?? '' : '';

export function hasDemoKey() {
  return Boolean(key);
}

export function clearDemoKey() {
  key = '';
  sessionStorage.removeItem(keyName);
}

async function request(path,access,command) {
  const headers = {Authorization:'Bearer '+access};
  if (command) headers['Content-Type'] = 'application/json';
  const response = await fetch(new URL(path,configured),{
    method:command?'POST':'GET',
    headers,body:command?JSON.stringify(command):undefined,
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)
  });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.error ?? 'No se pudo consultar la demostración.'),{status:response.status});
  return payload;
}

export async function openDemo(access) {
  const result = await request('/api/demo',access);
  sessionStorage.setItem(keyName,access);
  key = access;
  return result;
}

export async function readDemo() {
  return request('/api/demo',key);
}

export async function writeDemo(role,action,data,context) {
  const id = crypto.randomUUID();
  const command = {id,role,action,data,context};
  try {
    return await request('/api/demo/actions',key,command);
  } catch (error) {
    if (error.status && error.status < 500) throw error;
    return request('/api/demo/actions',key,command);
  }
}
