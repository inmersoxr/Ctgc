import {dishAvailable,list} from '../src/world.mjs';

export const tableRoute = /^\/api\/demo\/tables\/([a-zA-Z0-9-]{1,80})\/session$/;
const hours = 12*60*60*1000;
const encoder = new TextEncoder();

export async function fingerprint(value) {
  const digest = await crypto.subtle.digest('SHA-256',encoder.encode(value));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export function installTableAccess(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS table_sessions (
    fingerprint TEXT PRIMARY KEY,
    id TEXT UNIQUE NOT NULL,
    table_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    source TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS table_sessions_source_time ON table_sessions(source,created_at);
  CREATE INDEX IF NOT EXISTS table_sessions_expiry ON table_sessions(expires_at);`);
}

export async function issueTableAccess(storage,world,tableId,request) {
  const table = world.entities[tableId];
  if (table?.type!=='table') return Response.json({error:'La carta de esta mesa no está disponible.'},{status:404});
  const key = 'table-'+crypto.randomUUID()+crypto.randomUUID();
  const digest = await fingerprint(key);
  const source = await fingerprint(request.headers.get('CF-Connecting-IP')??'runner');
  const now = Date.now();
  return storage.transactionSync(()=>{
    const sql = storage.sql;
    sql.exec('DELETE FROM table_sessions WHERE expires_at<=?',now);
    const {issued} = sql.exec('SELECT count(*) AS issued FROM table_sessions WHERE source=? AND created_at>?',source,now-60000).one();
    if (issued>=12) return Response.json({error:'Espera un momento antes de volver a abrir la carta.'},{status:429});
    const id = crypto.randomUUID();
    sql.exec('INSERT INTO table_sessions VALUES (?,?,?,?,?,?)',digest,id,tableId,now+hours,now,source);
    return Response.json({key,tableId,sessionId:id},{status:201});
  });
}

export async function findTableAccess(sql,header) {
  if (!/^Bearer table-[a-f0-9-]{72}$/.test(header)) return null;
  const digest = await fingerprint(header.slice(7));
  return sql.exec('SELECT id,table_id FROM table_sessions WHERE fingerprint=? AND expires_at>?',digest,Date.now()).toArray()[0]??null;
}

export function tableCanAct(world,session,action,data) {
  const table = world.entities[session.table_id];
  const dishAtTable = id => {
    const item = world.entities[id];
    return item?.type==='dish' && item.site===table?.site;
  };
  if (action==='previewDish') return dishAtTable(data.id);
  if (action==='service') return data.table===session.table_id;
  if (action==='order') return data.table===session.table_id && !data.dining &&
    Array.isArray(data.lines) && data.lines.every(line=>dishAtTable(line?.id));
  if (['requestBill','tablePay','review'].includes(action)) {
    const order = world.entities[data.id];
    return order?.type==='order' && order.table===session.table_id && order.tableSession===session.id;
  }
  return false;
}

export function tableWorld(world,session) {
  const table = world.entities[session.table_id];
  if (table?.type!=='table') return {revision:0,entities:{},events:[]};
  const site = world.entities[table.site];
  const menu = list(world,'dish').filter(dish=>dish.site===table.site);
  const stocks = new Set(menu.flatMap(dish=>Object.keys(dish.recipe)));
  const orders = list(world,'order').filter(order=>order.table===table.id&&order.tableSession===session.id);
  const orderIds = new Set(orders.map(order=>order.id));
  const entries = [
    {id:table.id,type:'table',name:table.name,site:table.site},
    {id:site.id,type:'site',name:site.name},
    ...menu.map(dish=>({
      id:dish.id,type:'dish',name:dish.name,site:dish.site,station:dish.station,price:dish.price,
      recipe:dish.recipe,description:dish.description,category:dish.category,image:dish.image,vegetarian:dish.vegetarian,paused:dish.paused,available:dishAvailable(world,dish)
    })),
    ...[...stocks].map(id=>({id,type:'stock',name:world.entities[id].name})),
    ...orders,
    ...list(world,'review').filter(review=>orderIds.has(review.order))
  ];
  const events = world.events.filter(event=>orderIds.has(event.subject));
  return {revision:events[0]?.revision??0,entities:Object.fromEntries(entries.map(entity=>[entity.id,entity])),events};
}
