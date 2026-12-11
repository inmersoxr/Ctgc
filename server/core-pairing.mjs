const encoder=new TextEncoder();
const algorithm={name:'HMAC',hash:'SHA-256'};
export const pairingObject='ctgc-core-pairing';
export const leaseMilliseconds=10*60*1000;
const originPattern=/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com$/;

async function hmacKey(bytes){
  return crypto.subtle.importKey('raw',bytes,algorithm,false,['sign','verify']);
}

async function pairingKey(secret){
  const master=await hmacKey(encoder.encode(secret));
  return hmacKey(await crypto.subtle.sign('HMAC',master,encoder.encode('ctgc-core-pair/v1')));
}

export async function pairedCoreToken(secret,nonce){
  const key=await pairingKey(secret);
  const token=await crypto.subtle.sign('HMAC',key,encoder.encode('ctgc-core-data/v1\n'+nonce));
  return Array.from(new Uint8Array(token),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function signedPairing(request,secret,now=Date.now()){
  const signature=request.headers.get('Authorization')?.match(/^CTGC-Pair ([a-f0-9]{64})$/)?.[1];
  if(!signature||typeof secret!=='string'||secret.length<32)return null;
  if(Number(request.headers.get('Content-Length'))>256)return null;
  const payload=await request.json().catch(()=>null);
  const {origin,issuedAt,nonce}=payload??{};
  if(typeof origin!=='string'||!originPattern.test(origin)||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||
    !Number.isSafeInteger(issuedAt)||Math.abs(now-issuedAt)>120000)return null;
  const bytes=Uint8Array.from(signature.match(/../g),byte=>Number.parseInt(byte,16));
  const key=await pairingKey(secret);
  const valid=await crypto.subtle.verify('HMAC',key,bytes,encoder.encode(origin+'\n'+issuedAt+'\n'+nonce));
  return valid?{origin,issuedAt,nonce}:null;
}
