import {addOrganizationSeed} from './organization.mjs';
import {addRestaurantCatalog} from './restaurant-catalog.mjs';
import { apply, seed, scenarioParticipants } from './world.mjs';

const database = new Promise((resolve,reject)=>{
  const request=indexedDB.open('ctgc-world',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('world');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
});
export const changes = new BroadcastChannel('ctgc-world');
async function transact(mode, update) {
  const db=await database;
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('world',mode);
    const store=transaction.objectStore('world');
    let value,error;
    const read=store.get('current');
    read.onsuccess=()=>{
      try {
        value=read.result??seed();
        if(!value.entities['family-ortega']){
          for(const person of scenarioParticipants)value.entities[person.id]??=structuredClone(person);
          value.entities.m1.familyId='family-ortega';
        }
        addOrganizationSeed(value.entities);
        addRestaurantCatalog(value.entities);
        if(update){
          value=update(value);
          store.put(value,'current');
        }
      } catch(e){error=e;transaction.abort();}
    };
    transaction.oncomplete=()=>resolve(value);
    transaction.onabort=()=>reject(error??transaction.error);
    transaction.onerror=()=>reject(transaction.error);
  });
}
export const read=()=>transact('readonly');
export async function write(role,action,data,context) {
  const result=await transact('readwrite',w=>apply(w,role,action,data,undefined,undefined,context));
  changes.postMessage(result.revision);
  return result;
}
export async function reset() {
  const value=await transact('readwrite',seed);
  changes.postMessage(0);
  return value;
}
