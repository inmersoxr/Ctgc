const encoder=new TextEncoder();
export const bridgeObject='ctgc-core-outbound';
async function digestKey(secret,message){
  const key=await crypto.subtle.importKey('raw',secret,{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(message)));
}
export async function bridgeToken(secret){
  const pair=await digestKey(encoder.encode(secret),'ctgc-core-pair/v1');
  const token=await digestKey(pair,'ctgc-core-outbound/v1');
  return Array.from(token,byte=>byte.toString(16).padStart(2,'0')).join('');
}
export async function bridgeAuthorized(request,secret){
  if(typeof secret!=='string')return false;
  const actual=request.headers.get('Authorization')??'';
  const expected='Bearer '+await bridgeToken(secret);
  if(actual.length!==expected.length)return false;
  const a=encoder.encode(actual),b=encoder.encode(expected);
  return a.reduce((value,byte,index)=>value|(byte^b[index]),0)===0;
}
export function allowedCoreRequest(path,method){
  return method==='POST'&&path==='/v1/entityization'||
    method==='GET'&&/^\/v1\/entities\/[a-zA-Z0-9:-]+(?:\/graph\?depth=1)?$/.test(path);
}
