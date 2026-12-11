import {DurableObject} from 'cloudflare:workers';
import {apply,roles,seed} from '../src/world.mjs';
import {addOrganizationSeed} from '../src/organization.mjs';
import {addRestaurantCatalog} from '../src/restaurant-catalog.mjs';
import {coreClient} from './entity-core.mjs';
import {allowedCoreRequest,bridgeAuthorized,bridgeObject} from './core-bridge.mjs';
import {operationBatch} from './demo-projection.mjs';
import {projectionNamespace,queueProjection} from './queue-projection.mjs';
import {findParticipant,grantRequest,installParticipantAccess,operationalAudit,participantActive,participantCanAct,participantIdentity,participantWorld} from './participant-access.mjs';
import {findTableAccess,installTableAccess,issueTableAccess,tableCanAct,tableRoute,tableWorld} from './table-access.mjs';

const json = (value,status=200) => Response.json(value,{status});
const fail = (message,status) => json({error:message},status);
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const encoder = new TextEncoder();
const locationRelation={
  reservation:{type:'located_in',field:'site'},
  dining:{type:'for_table',field:'table'},
  order:{type:'for_table',field:'table'}
};

async function authorized(request,env) {
  if (typeof env.CTGC_DEMO_KEY !== 'string' || env.CTGC_DEMO_KEY.length < 24) return false;
  const received = request.headers.get('Authorization') ?? '';
  if (received.length > 256) return false;
  const digests = await Promise.all([received,'Bearer '+env.CTGC_DEMO_KEY]
    .map(value=>crypto.subtle.digest('SHA-256',encoder.encode(value))));
  const a = new Uint8Array(digests[0]), b = new Uint8Array(digests[1]);
  return a.reduce((difference,byte,i)=>difference|(byte^b[i]),0)===0;
}

export default {
  async fetch(request,env) {
    const response = await route(request,env);
    const headers = new Headers(response.headers);
    headers.set('Cache-Control','no-store');
    headers.set('Vary','Origin');
    if (request.headers.get('Origin') === env.CTGC_FRONTEND_ORIGIN) {
      headers.set('Access-Control-Allow-Origin',env.CTGC_FRONTEND_ORIGIN);
      headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers','Authorization, Content-Type');
    }
    return new Response(response.body,{status:response.status,headers});
  }
};

async function route(request,env) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== env.CTGC_FRONTEND_ORIGIN) return fail('Origen no autorizado.',403);
  const url=new URL(request.url);
  const path=url.pathname;
  if(path==='/api/demo/core/bridge'){
    if(origin||request.method!=='POST')return fail('Ruta reservada al conector de Core.',403);
    if(!await bridgeAuthorized(request,env.CTGC_ENTITY_TOKEN))return fail('Conector no autorizado.',401);
    return env.CTGC.getByName(bridgeObject).fetch(request);
  }
  const practice=url.searchParams.get('scenario')==='practice';
  const table = tableRoute.test(path);
  const coreGraph=/^\/api\/demo\/core\/graph\/[a-zA-Z0-9:-]+$/.test(path);
  const participant = /^\/api\/demo\/participants(?:\/(?:invite|accept|revoke|assign|switch))?$/.test(path);
  if (!table && !participant && !coreGraph && !['/api/demo','/api/demo/actions','/api/demo/core','/api/demo/reset'].includes(path)) return fail('Ruta inexistente.',404);
  if (request.method === 'OPTIONS') return new Response(null,{status:204});
  const method = table || path.endsWith('/reset') || path.endsWith('/actions') || (participant && !path.endsWith('/participants')) ? 'POST' : 'GET';
  if (request.method !== method) return fail('Método no permitido.',405);
  try {
    return await env.CTGC.getByName(practice?'ctgc-practice':'ctgc-demo').fetch(request);
  } catch {
    return fail('El servicio de demostración no está disponible.',503);
  }
}

export class ClubDemo extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env);
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    this.env = env;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS world (id INTEGER PRIMARY KEY, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS actions (id TEXT PRIMARY KEY, command TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS outbox (seq INTEGER PRIMARY KEY, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS practice_state (id INTEGER PRIMARY KEY, generation TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS bridge_meta(id INTEGER PRIMARY KEY,last_seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS bridge_jobs(id TEXT PRIMARY KEY,fingerprint TEXT NOT NULL,payload TEXT NOT NULL,
        result TEXT,lease INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS core_references(namespace TEXT NOT NULL, external_id TEXT NOT NULL,
        core_id TEXT NOT NULL, confirmed_at TEXT NOT NULL, PRIMARY KEY(namespace,external_id));`);
    installTableAccess(this.sql);
    installParticipantAccess(this.sql);
  }

  snapshot() {
    const saved = this.sql.exec('SELECT payload FROM world WHERE id=1').toArray()[0];
    const world=saved?JSON.parse(saved.payload):seed();
    if(saved){
      addOrganizationSeed(world.entities);
      addRestaurantCatalog(world.entities);
    }
    const practice=this.sql.exec('SELECT generation FROM practice_state WHERE id=1').toArray()[0];
    if(practice)world.generation=practice.generation;
    return world;
  }

  state(session,actor) {
    const {operations,...world} = this.snapshot();
    if (session) return json({world:{...tableWorld(world,session),generation:world.generation},sessionId:session.id});
    if (actor) {
      const scoped=participantWorld(world,actor);
      if(actor.role==='manager')scoped.events=operationalAudit(this.sql,scoped.events,world.entities);
      return json({world:{...scoped,generation:world.generation},participant:participantIdentity(this.sql,world,actor)});
    }
    const {count} = this.sql.exec('SELECT count(*) AS count FROM outbox').one();
    world.events=operationalAudit(this.sql,world.events,world.entities,true);
    return json({world,corePending:count});
  }

  async scheduleOutbox() {
    if (await this.storage.getAlarm() === null) await this.storage.setAlarm(Date.now()+3000);
  }

  async resetPractice(request,presenter,practice) {
    if(!presenter||!practice)return fail('La restauración solo se autoriza en el escenario de prueba.',403);
    const data=await request.json().catch(()=>null);
    if(!data||typeof data.generation!=='string'||!Number.isSafeInteger(data.revision)){
      return fail('Confirma la versión del escenario de prueba antes de restaurarlo.',400);
    }
    return this.storage.transactionSync(()=>{
      const current=this.snapshot();
      if(data.generation!==current.generation||data.revision!==current.revision){
        return fail('El escenario cambió. Revisa la versión actual antes de restaurar.',409);
      }
      this.sql.exec('UPDATE practice_state SET generation=? WHERE id=1',crypto.randomUUID());
      this.sql.exec('DELETE FROM world WHERE id=1');
      this.sql.exec('DELETE FROM actions');
      return this.state(null,null);
    });
  }

  async confirmedGraph(key,presenter) {
    if(!presenter)return fail('La consulta de Core está reservada para la administración.',403);
    const world=this.snapshot();
    const entity=Object.hasOwn(world.entities,key)?world.entities[key]:null;
    if(!entity)return fail('La entidad no está disponible en este escenario.',404);
    const namespace=projectionNamespace('ctgc:'+entity.type,world.generation);
    const knownReference=(namespace,id)=>this.sql.exec('SELECT core_id,confirmed_at FROM core_references WHERE namespace=? AND external_id=?',
      namespace,id).toArray()[0];
    const reference=knownReference(namespace,key);
    if(!reference)return fail('El Worker aún no tiene un acuse de Core para esta entidad.',404);
    try{
      const client=await this.coreRemote();
      const location=locationRelation[entity.type];
      const [graph,record]=await Promise.all([
        client.graph(reference.core_id),location?client.readEntity(reference.core_id):null
      ]);
      if(!graph.nodes?.some(node=>node.id===reference.core_id))return fail('Core no devolvió la entidad solicitada.',503);
      const locationKey=record?.state?.[location?.field];
      const target=typeof locationKey==='string'?knownReference(
        projectionNamespace('ctgc:'+location.field,world.generation),locationKey
      ):null;
      const activeTarget=target&&graph.edges.some(edge=>edge.source_id===reference.core_id&&
        edge.type===location.type&&edge.target_id===target.core_id)?target.core_id:null;
      const nodes=new Map(graph.nodes.map(node=>[node.id,node.attributes?.name??node.type]));
      const relationships=graph.edges.filter(edge=>edge.source_id===reference.core_id||edge.target_id===reference.core_id)
        .map(edge=>{
          const outgoing=edge.source_id===reference.core_id;
          const relation={type:edge.type,name:nodes.get(outgoing?edge.target_id:edge.source_id)};
          if(activeTarget&&outgoing&&edge.type===location.type)relation.location=edge.target_id===activeTarget?'Vigente':'Anterior';
          return relation;
        })
        .filter(edge=>typeof edge.name==='string');
      const locationPending=Boolean(location&&entity[location.field]!==locationKey);
      return json({confirmedAt:reference.confirmed_at,relationships,locationPending});
    }catch{
      return fail('Core no está disponible para comprobar las relaciones ahora.',503);
    }
  }

  async coreRemote() {
    const broker=this.env.CTGC.getByName(bridgeObject);
    return coreClient({...this.env,CTGC_ENTITY_ORIGIN:'https://ctgc-core.invalid'},async(url,options)=>{
      const path=new URL(url).pathname+new URL(url).search;
      if(path==='/v1/context/status'){
        if(!await broker.bridgeHealthy())return new Response(null,{status:503});
        return Response.json({space:'ctgc'});
      }
      return Response.json(await broker.requestCore(path,options.method,options.body?JSON.parse(options.body):null));
    });
  }

  async bridgeHealthy() {
    const last=this.sql.exec('SELECT last_seen FROM bridge_meta WHERE id=1').toArray()[0]?.last_seen;
    return Number.isFinite(last)&&Date.now()-last<45000;
  }

  async requestCore(path,method,body) {
    if(!allowedCoreRequest(path,method))throw Error('Consulta de Core no autorizada.');
    const id=method==='POST'?body.request_id:crypto.randomUUID();
    const payload=JSON.stringify({path,method,body});
    const previous=this.sql.exec('SELECT fingerprint FROM bridge_jobs WHERE id=?',id).toArray()[0];
    if(previous&&previous.fingerprint!==payload)throw Error('Conflicto de identidad del trabajo.');
    this.sql.exec('INSERT OR IGNORE INTO bridge_jobs(id,fingerprint,payload,created) VALUES (?,?,?,?)',id,payload,payload,Date.now());
    const deadline=Date.now()+7000;
    while(Date.now()<deadline){
      const row=this.sql.exec('SELECT result FROM bridge_jobs WHERE id=?',id).toArray()[0];
      if(row?.result){
        const response=JSON.parse(row.result);
        if(response.status<200||response.status>=300){
          this.sql.exec('DELETE FROM bridge_jobs WHERE id=?',id);
          throw Error('Core rechazó el trabajo.');
        }
        return response.body;
      }
      await new Promise(resolve=>setTimeout(resolve,150));
    }
    throw Error('Core aún no confirmó el trabajo.');
  }

  async bridgeExchange(request) {
    const raw=await request.text();
    if(new TextEncoder().encode(raw).length>2000000)return fail('Respuesta demasiado grande.',413);
    let input;
    try{input=JSON.parse(raw);}catch{return fail('Solicitud inválida.',400);}
    if(!input||!Array.isArray(input.results)||input.results.length>10||input.space!=='ctgc')return fail('Respuesta inválida.',400);
    return this.storage.transactionSync(()=>{
      for(const result of input.results){
        if(!result||typeof result.id!=='string'||!Number.isInteger(result.status)||result.status<100||result.status>599||
          !result.body||typeof result.body!=='object')return fail('Confirmación inválida.',400);
        if(!this.sql.exec('SELECT id FROM bridge_jobs WHERE id=?',result.id).toArray().length)return fail('Trabajo desconocido.',409);
      }
      for(const result of input.results){
        const row=this.sql.exec('SELECT result FROM bridge_jobs WHERE id=?',result.id).toArray()[0];
        if(!row.result)this.sql.exec('UPDATE bridge_jobs SET result=? WHERE id=?',JSON.stringify({status:result.status,body:result.body}),result.id);
      }
      this.sql.exec('DELETE FROM bridge_jobs WHERE created<? AND result IS NOT NULL',Date.now()-86400000);
      const tasks=this.sql.exec('SELECT id,payload FROM bridge_jobs WHERE result IS NULL AND lease<? ORDER BY created,id LIMIT 10',Date.now()).toArray();
      for(const task of tasks)this.sql.exec('UPDATE bridge_jobs SET lease=? WHERE id=?',Date.now()+30000,task.id);
      this.sql.exec('INSERT INTO bridge_meta VALUES (1,?) ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen',Date.now());
      return json({accepted:input.results.map(result=>result.id),tasks:tasks.map(task=>({id:task.id,...JSON.parse(task.payload)}))});
    });
  }

  async fetch(request) {
    const url=new URL(request.url);
    const path=url.pathname;
    if(path==='/api/demo/core/bridge')return this.bridgeExchange(request);
    const practice=url.searchParams.get('scenario')==='practice';
    if(practice)this.sql.exec('INSERT OR IGNORE INTO practice_state VALUES (1,?)',crypto.randomUUID());
    const table = path.match(tableRoute);
    if (table) return issueTableAccess(this.storage,this.snapshot(),table[1],request);
    if (path==='/api/demo/participants/accept') {
      if (/^Bearer invite-[\da-f-]{72}$/.test(request.headers.get('Authorization')??'')) await this.scheduleOutbox();
      return grantRequest(this.storage,this.snapshot(),request,path,false,null);
    }
    const presenter = await authorized(request,this.env);
    const header = request.headers.get('Authorization')??'';
    const session = presenter ? null : await findTableAccess(this.sql,header);
    const participant = presenter || session ? null : await findParticipant(this.sql,header);
    if (!presenter && !session && !participant) return fail('Ingresa el código de acceso de la demostración.',401);
    if (participant?.role==='member'&&this.snapshot().entities[participant.member]?.state!=='Activa') {
      return fail('La membresía no tiene acceso activo.',401);
    }
    if (participant&&!this.snapshot().entities[participant.unit]) return fail('El ámbito ya no existe en este escenario.',401);
    if(path==='/api/demo/reset')return this.resetPractice(request,presenter,practice);
    if (path.startsWith('/api/demo/participants')) {
      if ((presenter||participant?.role==='manager')&&request.method==='POST'&&!path.endsWith('/switch')) await this.scheduleOutbox();
      return grantRequest(this.storage,this.snapshot(),request,path,presenter,participant);
    }
    if (path.startsWith('/api/demo/core/graph/')) return this.confirmedGraph(path.split('/').at(-1),presenter);
    if (path === '/api/demo/core') {
      if (!presenter) return fail('Esta consulta está reservada para la administración.',403);
      try {
        await (await this.coreRemote()).verifySpace();
        return json({space:this.env.CTGC_ENTITY_SPACE,connected:true});
      } catch {
        return fail('Entity Core no confirmó la conexión.',503);
      }
    }
    if (request.method === 'GET') return this.state(session,participant);
    const input = await request.text();
    if (encoder.encode(input).length > 16384) return fail('Operación demasiado grande.',413);
    let command;
    try { command = JSON.parse(input); } catch { return fail('Operación mal formada.',400); }
    const {id,role,action,data,context,generation} = command ?? {};
    if (typeof id !== 'string' || !uuid.test(id) || typeof role !== 'string' || !Object.hasOwn(roles,role) ||
        typeof action !== 'string' || !/^[A-Za-z]{1,30}$/.test(action) ||
        !data || typeof data !== 'object' || Array.isArray(data)) {
      return fail('Operación no válida.',400);
    }
    if (session && role!=='member') return fail('La sesión solo autoriza el servicio de esta mesa.',403);
    const {memberId,tableId,tableSession} = context ?? {};
    const actor = session ? {tableId:session.table_id,tableSession:session.id}
      : participant ? {unitId:participant.unit,participantId:participant.person,memberId:participant.role==='member'?participant.member:undefined}
      : tableId ? {tableId,tableSession} : {memberId};
    const normalized = JSON.stringify({role,action,data,actor});
    // Schedule before the transaction. An alarm never sees uncommitted SQLite writes.
    await this.scheduleOutbox();
    return this.storage.transactionSync(()=>{
      const before = this.snapshot();
      if (practice&&generation!==before.generation) return fail('El escenario de prueba cambió. Vuelve a cargar los datos.',409);
      if (participant && !participantActive(this.sql,participant)) return fail('El acceso fue revocado.',401);
      const previous = this.sql.exec('SELECT command FROM actions WHERE id=?',id).toArray()[0];
      if (previous) return previous.command === normalized ? this.state(session,participant) : fail('Operación repetida con otros datos.',409);
      if (participant && !participantCanAct(before,participant,role,action,data)) return fail('Esta identidad no tiene autorización para esta unidad.',403);
      if (session && !tableCanAct(before,session,action,data)) return fail('La sesión solo autoriza operaciones de esta mesa.',403);
      if (role==='member' && (actor.tableId
        ? typeof actor.tableId !== 'string' || !Object.hasOwn(before.entities,actor.tableId) || before.entities[actor.tableId]?.type!=='table' || typeof actor.tableSession!=='string' || !uuid.test(actor.tableSession)
        : typeof actor.memberId !== 'string' || !Object.hasOwn(before.entities,actor.memberId) || before.entities[actor.memberId]?.type!=='member')) {
        return fail('El socio o la mesa no está disponible.',400);
      }
      let after;
      try { after = apply(before,role,action,data,id,undefined,actor); }
      catch (error) {
        return fail(error.constructor === Error ? error.message : 'No se pudo aplicar la operación.',409);
      }
      const batch = operationBatch(before,after);
      if (batch.entities.length>500 || batch.relations.length>1000) return fail('La operación excede el tamaño admitido por Core.',409);
      this.sql.exec('INSERT INTO actions VALUES (?,?)',id,normalized);
      this.sql.exec('INSERT INTO world VALUES (1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',JSON.stringify(after));
      queueProjection(this.sql,batch,before.generation);
      return this.state(session,participant);
    });
  }

  async alarm() {
    let core;
    for (let i=0;i<12;i++) {
      const row = this.sql.exec('SELECT seq,payload FROM outbox ORDER BY seq LIMIT 1').toArray()[0];
      if (!row) return;
      const batch=JSON.parse(row.payload);
      let result;
      try {
        core??=await this.coreRemote();
        result=await core.entityize(batch);
      }
      catch {
        await this.storage.setAlarm(Date.now()+30000);
        return;
      }
      this.storage.transactionSync(()=>{
        const time=new Date().toISOString();
        batch.entities.forEach((entity,index)=>this.sql.exec(`INSERT INTO core_references VALUES (?,?,?,?)
          ON CONFLICT(namespace,external_id) DO UPDATE SET core_id=excluded.core_id,confirmed_at=excluded.confirmed_at`,
          entity.namespace,entity.key,result.entities[index],time));
        this.sql.exec('DELETE FROM outbox WHERE seq=?',row.seq);
      });
    }
    if (this.sql.exec('SELECT seq FROM outbox LIMIT 1').toArray().length) {
      const next = await this.storage.getAlarm();
      if (next === null) await this.storage.setAlarm(Date.now()+1000);
    }
  }
}
