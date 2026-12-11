import {DurableObject} from 'cloudflare:workers';
import {apply,roles,seed} from '../src/world.mjs';
import {addOrganizationSeed} from '../src/organization.mjs';
import {addRestaurantCatalog} from '../src/restaurant-catalog.mjs';
import {coreClient} from './entity-core.mjs';
import {operationBatch} from './demo-projection.mjs';
import {findParticipant,grantRequest,installParticipantAccess,participantActive,participantCanAct,participantIdentity,participantWorld} from './participant-access.mjs';
import {findTableAccess,installTableAccess,issueTableAccess,tableCanAct,tableRoute,tableWorld} from './table-access.mjs';

const json = (value,status=200) => Response.json(value,{status});
const fail = (message,status) => json({error:message},status);
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const encoder = new TextEncoder();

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
  const path = new URL(request.url).pathname;
  const table = tableRoute.test(path);
  const participant = /^\/api\/demo\/participants(?:\/(?:invite|accept|revoke|assign|switch))?$/.test(path);
  if (!table && !participant && !['/api/demo','/api/demo/actions','/api/demo/core'].includes(path)) return fail('Ruta inexistente.',404);
  if (request.method === 'OPTIONS') return new Response(null,{status:204});
  const method = table || path.endsWith('/actions') || (participant && !path.endsWith('/participants')) ? 'POST' : 'GET';
  if (request.method !== method) return fail('Método no permitido.',405);
  try {
    return await env.CTGC.getByName('ctgc-demo').fetch(request);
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
      CREATE TABLE IF NOT EXISTS outbox (seq INTEGER PRIMARY KEY, payload TEXT NOT NULL);`);
    installTableAccess(this.sql);
    installParticipantAccess(this.sql);
  }

  snapshot() {
    const saved = this.sql.exec('SELECT payload FROM world WHERE id=1').toArray()[0];
    if (!saved) return seed();
    const world=JSON.parse(saved.payload);
    addOrganizationSeed(world.entities);
    addRestaurantCatalog(world.entities);
    return world;
  }

  state(session,actor) {
    const {operations,...world} = this.snapshot();
    if (session) return json({world:tableWorld(world,session),sessionId:session.id});
    if (actor) return json({world:participantWorld(world,actor),participant:participantIdentity(this.sql,world,actor)});
    const {count} = this.sql.exec('SELECT count(*) AS count FROM outbox').one();
    return json({world,corePending:count});
  }

  async scheduleOutbox() {
    if (await this.storage.getAlarm() === null) await this.storage.setAlarm(Date.now()+3000);
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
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
    if (path.startsWith('/api/demo/participants')) {
      if ((presenter||participant?.role==='manager')&&request.method==='POST'&&!path.endsWith('/switch')) await this.scheduleOutbox();
      return grantRequest(this.storage,this.snapshot(),request,path,presenter,participant);
    }
    if (path === '/api/demo/core') {
      if (!presenter) return fail('Esta consulta está reservada para la administración.',403);
      try {
        await coreClient(this.env).verifySpace();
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
    const {id,role,action,data,context} = command ?? {};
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
      if (participant && !participantActive(this.sql,participant)) return fail('El acceso fue revocado.',401);
      const previous = this.sql.exec('SELECT command FROM actions WHERE id=?',id).toArray()[0];
      if (previous) return previous.command === normalized ? this.state(session,participant) : fail('Operación repetida con otros datos.',409);
      const before = this.snapshot();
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
      this.sql.exec('INSERT INTO outbox(payload) VALUES (?)',JSON.stringify(batch));
      return this.state(session,participant);
    });
  }

  async alarm() {
    const core = coreClient(this.env);
    for (let i=0;i<12;i++) {
      const row = this.sql.exec('SELECT seq,payload FROM outbox ORDER BY seq LIMIT 1').toArray()[0];
      if (!row) return;
      try { await core.entityize(JSON.parse(row.payload)); }
      catch {
        await this.storage.setAlarm(Date.now()+30000);
        return;
      }
      this.sql.exec('DELETE FROM outbox WHERE seq=?',row.seq);
    }
    if (this.sql.exec('SELECT seq FROM outbox LIMIT 1').toArray().length) {
      const next = await this.storage.getAlarm();
      if (next === null) await this.storage.setAlarm(Date.now()+1000);
    }
  }
}
