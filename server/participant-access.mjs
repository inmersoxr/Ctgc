import {participantRoles} from '../src/participant-roles.mjs';
import {isSocial,isSport,list,stockAt,taskExpenses} from '../src/world.mjs';
import {containsOrganization,entityWithinOrganization} from '../src/organization.mjs';
import {fingerprint} from './table-access.mjs';
import {memberCanAct,memberWorld} from './member-access.mjs';
import {queueProjection} from './queue-projection.mjs';

const day = 86400000;
const selectGrants = `SELECT g.id,g.person,p.name,g.role,g.unit,g.issuer,g.expires,g.accepted,g.revoked,m.member
  FROM participant_grants g JOIN participant_people p ON g.person=p.id LEFT JOIN participant_members m ON m.person=p.id`;
const json = (value,status=200)=>Response.json(value,{status});
const denied = ()=>json({error:'Esta identidad no tiene autorización para esta unidad.'},403);
const invalid = ()=>json({error:'La invitación no está disponible o ya fue utilizada.'},401);

export function installParticipantAccess(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS participant_people (id TEXT PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS participant_members (
    person TEXT PRIMARY KEY REFERENCES participant_people(id),
    member TEXT UNIQUE NOT NULL
  );
  CREATE TABLE IF NOT EXISTS participant_grants (
    id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES participant_people(id), role TEXT NOT NULL, unit TEXT NOT NULL, issuer TEXT,
    invite TEXT UNIQUE, expires INTEGER NOT NULL, accepted INTEGER, revoked INTEGER,
    session TEXT UNIQUE, session_expires INTEGER
  );
  CREATE TABLE IF NOT EXISTS participant_sessions (
    digest TEXT PRIMARY KEY, grant_id TEXT NOT NULL REFERENCES participant_grants(id),
    expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS participant_audit (
    grant_id TEXT NOT NULL REFERENCES participant_grants(id),
    event TEXT NOT NULL, actor TEXT, occurred_at INTEGER NOT NULL
  );`);
}

function active(sql,grant,visited=new Set()) {
  if (!grant || grant.revoked || visited.has(grant.id)) return false;
  if (!grant.issuer) return true;
  visited.add(grant.id);
  const parent = sql.exec(selectGrants+' WHERE g.id=?',grant.issuer).toArray()[0];
  return Boolean(parent?.accepted) && active(sql,parent,visited);
}

export function participantActive(sql,actor) {
  const current = sql.exec(selectGrants+' WHERE g.id=?',actor.id).toArray()[0];
  return active(sql,current);
}

export async function findParticipant(sql,header) {
  if (!/^Bearer participant-[\da-f-]{72}$/.test(header)) return null;
  const digest = await fingerprint(header.slice(7));
  const now=Date.now();
  const record = sql.exec(selectGrants+` WHERE (g.session=? AND g.session_expires>?)
    OR g.id IN (SELECT grant_id FROM participant_sessions WHERE digest=? AND expires>?)`,digest,now,digest,now).toArray()[0];
  return active(sql,record) ? record : null;
}

export function participantIdentity(sql,world,actor) {
  const contexts=sql.exec(selectGrants+' WHERE g.person=? AND g.accepted IS NOT NULL ORDER BY p.name,g.unit,g.role',actor.person).toArray()
    .filter(grant=>active(sql,grant)&&world.entities[grant.unit]?.type==='organization')
    .map(({id,role,unit})=>({id,role,unit,name:world.entities[unit]?.name??unit}));
  return {id:actor.person,name:actor.name,role:actor.role,unit:actor.unit,grant:actor.id,member:actor.role==='member'?actor.member:undefined,contexts};
}

export function operationalAudit(sql,events,entities,presenter=false) {
  const actorIds=[...new Set(events.filter(event=>event.actor&&event.role!=='member').map(event=>event.actor))];
  const people=actorIds.length?sql.exec(
    'SELECT id,name FROM participant_people WHERE id IN (SELECT value FROM json_each(?))',JSON.stringify(actorIds)
  ).toArray():[];
  const byId=new Map(people.map(person=>[person.id,person.name]));
  return events.map(event=>{
    let actorName=byId.get(event.actor)??'Presentación';
    if(event.role==='member'){
      const memberOrTable=entities[event.actor];
      actorName=memberOrTable?.type==='table'?'Sesión de mesa':'Socio';
      if(presenter&&memberOrTable)actorName=memberOrTable.name;
    }
    return {...event,actorName};
  });
}

function canGrant(world,presenter,actor,unit,role) {
  if (role==='member') return presenter&&unit==='ctgc';
  if (!participantRoles.includes(role) || world.entities[unit]?.type!=='organization') return false;
  const sites=list(world,'site').filter(site=>containsOrganization(world.entities,site.unit,unit));
  if (role==='sports'&&!sites.some(isSport)) return false;
  if (role==='events'&&!sites.some(isSocial)) return false;
  if (role==='membership'&&!['ctgc','community'].includes(unit)) return false;
  if (['food','waiter','kitchen','pos'].includes(role)&&!sites.some(site=>site.category==='Gastronomía')) return false;
  if (['cleaning','maintenance','security','ops'].includes(role)&&!sites.length) return false;
  if (presenter) return true;
  return actor?.role==='manager' && containsOrganization(world.entities,unit,actor.unit) && (role!=='manager'||unit!==actor.unit);
}

function recordGrant(sql,world,id,event,actor,now) {
  sql.exec('INSERT INTO participant_audit VALUES (?,?,?,?)',id,event,actor?.person??null,now);
  const grant=sql.exec(selectGrants+' WHERE g.id=?',id).one();
  const parent=grant.issuer?sql.exec(selectGrants+' WHERE g.id=?',grant.issuer).toArray()[0]:null;
  const grantRef=key=>({namespace:'ctgc:grant',key});
  const personRef=key=>({namespace:'ctgc:participant',key});
  const orgRef=key=>({namespace:'ctgc:organization',key});
  const lifecycle=item=>item.revoked?'Revocado':item.accepted?'Activo':'Invitado';
  const grantEntity=item=>({
    ...grantRef(item.id),type:'AccessGrant',attributes:{role:item.role},
    state:{status:lifecycle(item),invitation_expires_at:new Date(item.expires).toISOString()}
  });
  const entities=[
    {...personRef(grant.person),type:'Participant',attributes:{name:grant.name}},
    grantEntity(grant),
    {...orgRef(grant.unit),type:'Organization',attributes:{name:world.entities[grant.unit]?.name??grant.unit}}
  ];
  const relations=[
    {source:grantRef(id),target:personRef(grant.person),type:'held_by'},
    {source:grantRef(id),target:orgRef(grant.unit),type:'scoped_to'}
  ];
  if(grant.member&&world.entities[grant.member]){
    const memberRef={namespace:'ctgc:member',key:grant.member};
    entities.push({...memberRef,type:'Member',attributes:{name:world.entities[grant.member].name}});
    relations.push({source:personRef(grant.person),target:memberRef,type:'represents'});
  }
  if(parent){
    entities.push(grantEntity(parent));
    relations.push({source:grantRef(id),target:grantRef(parent.id),type:'delegated_by'});
  }
  const batch={request_id:crypto.randomUUID(),source:'ctgc-demo-access',evidence_kind:'asserted',
    provenance:{event,participant:actor?.person??null,recorded_at:new Date(now).toISOString()},entities,relations};
  queueProjection(sql,batch,world.generation);
}

export async function grantRequest(storage,world,request,path,presenter,actor) {
  const sql=storage.sql;
  if (path.endsWith('/accept')) {
    const value = request.headers.get('Authorization')??'';
    if (!/^Bearer invite-[\da-f-]{72}$/.test(value)) return invalid();
    const invite = await fingerprint(value.slice(7));
    const key = 'participant-'+crypto.randomUUID()+crypto.randomUUID();
    const digest = await fingerprint(key);
    return storage.transactionSync(()=>{
      const grant = sql.exec(selectGrants+' WHERE g.invite=?',invite).toArray()[0];
      const now = Date.now();
      if (!active(sql,grant) || grant.accepted || grant.expires<=now || world.entities[grant.unit]?.type!=='organization') return invalid();
      if (grant.role==='member'&&world.entities[grant.member]?.state!=='Activa') return invalid();
      sql.exec('UPDATE participant_grants SET accepted=?, invite=NULL, session=?, session_expires=? WHERE id=?',
        now,digest,now+7*day,grant.id);
      recordGrant(sql,world,grant.id,'accepted',grant,now);
      return json({key,participant:{id:grant.person,name:grant.name,role:grant.role,unit:grant.unit}});
    });
  }
  if (!presenter && !actor) return denied();
  if (request.method==='GET') {
    if (!presenter && actor.role!=='manager') return denied();
    const rows = sql.exec(selectGrants+' ORDER BY g.expires DESC').toArray();
    return json({grants:rows.filter(grant=>presenter||grant.issuer===actor.id).map(grant=>({
      ...grant, effective:active(sql,grant)
    }))});
  }
  const input = await request.text();
  if (input.length>4096) return json({error:'La solicitud supera el tamaño admitido.'},413);
  let data;
  try { data=JSON.parse(input); } catch { return json({error:'Solicitud inválida.'},400); }
  if (path.endsWith('/switch')) {
    if (!actor||typeof data?.id!=='string') return denied();
    const key='participant-'+crypto.randomUUID()+crypto.randomUUID();
    const digest=await fingerprint(key);
    return storage.transactionSync(()=>{
      const target=sql.exec(selectGrants+' WHERE g.id=? AND g.person=? AND g.accepted IS NOT NULL',data.id,actor.person).toArray()[0];
      if (!participantActive(sql,actor)||!active(sql,target)||world.entities[target.unit]?.type!=='organization') return denied();
      const now=Date.now();
      sql.exec('DELETE FROM participant_sessions WHERE expires<=?',now);
      sql.exec('INSERT INTO participant_sessions VALUES (?,?,?)',digest,target.id,now+7*day);
      return json({key,participant:participantIdentity(sql,world,target)});
    });
  }
  if (!presenter && actor.role!=='manager') return denied();
  if (path.endsWith('/assign')) {
    const {person,unit,role}=data??{};
    if (typeof person!=='string'||typeof unit!=='string'||typeof role!=='string'||!canGrant(world,presenter,actor,unit,role)) return denied();
    return storage.transactionSync(()=>{
      if (!presenter&&!participantActive(sql,actor)) return denied();
      const candidates=sql.exec(selectGrants+' WHERE g.person=? AND g.accepted IS NOT NULL',person).toArray();
      if (role==='member'&&!candidates.some(grant=>grant.member&&world.entities[grant.member]?.type==='member')) return denied();
      if (!candidates.some(grant=>active(sql,grant)&&(presenter||grant.issuer===actor.id))) return denied();
      if (candidates.some(grant=>grant.unit===unit&&grant.role===role&&active(sql,grant))) {
        return json({error:'El participante ya tiene ese acceso.'},409);
      }
      const id=crypto.randomUUID(),now=Date.now();
      sql.exec('INSERT INTO participant_grants(id,person,role,unit,issuer,expires,accepted) VALUES (?,?,?,?,?,?,?)',
        id,person,role,unit,actor?.id??null,now+day,now);
      recordGrant(sql,world,id,'assigned',actor,now);
      return json({id},201);
    });
  }
  if (path.endsWith('/revoke')) {
    if (typeof data?.id!=='string') return denied();
    return storage.transactionSync(()=>{
      const target = sql.exec('SELECT id,issuer,revoked FROM participant_grants WHERE id=?',data.id).toArray()[0];
      if (!target || (!presenter && (target.issuer!==actor.id||!participantActive(sql,actor)))) return denied();
      if (!target.revoked) {
        const now=Date.now();
        sql.exec('UPDATE participant_grants SET revoked=?,invite=NULL,session=NULL WHERE id=?',now,target.id);
        recordGrant(sql,world,target.id,'revoked',actor,now);
      }
      return json({revoked:true});
    });
  }
  const {unit,role,member}=data??{};
  const memberRecord=role==='member'&&typeof member==='string' ? world.entities[member] : null;
  if (role==='member'&&(memberRecord?.type!=='member'||memberRecord.state!=='Activa')) return denied();
  const name = memberRecord?.name??(typeof data?.name==='string' ? data.name.trim() : '');
  if (!name || name.length>100 || typeof unit!=='string'||typeof role!=='string') return json({error:'Ingresa un nombre, perfil y unidad válidos.'},400);
  if (!canGrant(world,presenter,actor,unit,role)) return denied();
  const key = 'invite-'+crypto.randomUUID()+crypto.randomUUID();
  const digest = await fingerprint(key);
  return storage.transactionSync(()=>{
    if (!presenter && !participantActive(sql,actor)) return denied();
    const id=crypto.randomUUID(),now=Date.now(),expires=now+day;
    const existing=memberRecord?sql.exec('SELECT person FROM participant_members WHERE member=?',member).toArray()[0]:null;
    if (existing) {
      const assignments=sql.exec(selectGrants+" WHERE g.person=? AND g.role='member'",existing.person).toArray();
      if (assignments.some(grant=>active(sql,grant)&&(grant.accepted||grant.expires>now))) return json({error:'El socio ya tiene una invitación o acceso activo.'},409);
    }
    const person=existing?.person??crypto.randomUUID();
    if (!existing) {
      sql.exec('INSERT INTO participant_people VALUES (?,?)',person,name);
      if (memberRecord) sql.exec('INSERT INTO participant_members VALUES (?,?)',person,member);
    }
    sql.exec('INSERT INTO participant_grants(id,person,role,unit,issuer,invite,expires) VALUES (?,?,?,?,?,?,?)',
      id,person,role,unit,actor?.id??null,digest,expires);
    recordGrant(sql,world,id,'invited',actor,now);
    return json({id,key,expires},201);
  });
}

const operationalTypes = {
  manager:['organization','site','budget','document','entry','reservation','session','tee','dining','event','shift','order','task','staff','purchase','movement'],
  food:['organization','site','dish','table','order','review','task'],
  waiter:['organization','site','dish','table','order','service','dining'],
  kitchen:['organization','site','dish','table','order'],
  pos:['organization','site','dish','table','order','receipt'],
  sports:['organization','site','reservation','session','task','staff','enrollment'],
  hr:['organization','site','staff','task','entry','shift'],
  finance:['organization','site','entry','close','receipt','order','budget','event','task','purchase','movement'],
  cleaning:['organization','site','task','staff'],
  maintenance:['organization','site','task','staff','asset','observation','assetLog'],
  security:['organization','site','camera','sensor','observation','task'],
  purchase:['organization','site','stock','supplier','purchase','transfer','movement','task'],
  events:['organization','site','event','eventRequest','reservation','task','invite'],
  membership:['organization'],
  ops:['organization','site','reservation','session','tee','dining','event','task','asset','observation','staff']
};

export function participantWorld(world,actor) {
  if (actor.role==='member')return memberWorld(world,actor.member);
  const types = operationalTypes[actor.role];
  const department={hr:'Recursos humanos',finance:'Contabilidad',cleaning:'Limpieza',purchase:'Compras',
    maintenance:'Mantenimiento',security:'Seguridad',events:'Eventos'}[actor.role];
  const visible = Object.values(world.entities).filter(entity=>types.includes(entity.type)&&
    entityWithinOrganization(world.entities,entity,actor.unit)&&
    (entity.type!=='task'||!department||entity.department===department)&&
    (actor.role!=='hr'||entity.type!=='entry'||Boolean(entity.staff)));
  const ingredients = new Set(visible.filter(e=>e.type==='dish').flatMap(dish=>Object.keys(dish.recipe)
    .flatMap(id=>[id,stockAt(world,id,dish.site)?.id])));
  for (const stock of list(world,'stock')) if (ingredients.has(stock.id)&&!visible.includes(stock)) visible.push(stock);
  if(actor.role==='finance'){
    for(const task of list(world,'task')){
      if(task.department==='Contabilidad'||!entityWithinOrganization(world.entities,task,actor.unit))continue;
      const {id,type,name,site,state,department}=task;
      visible.push({id,type,name,site,state,department});
    }
  }
  if(actor.role==='purchase'&&world.entities.supplier1)visible.push(world.entities.supplier1);
  if(actor.role==='events'){
    const events=new Set(visible.filter(entity=>entity.type==='event').map(entity=>entity.id));
    visible.push(...['entry','movement'].flatMap(type=>list(world,type)).filter(entity=>events.has(entity.event)));
    for(const dish of list(world,'dish'))if(!dish.paused)visible.push({id:dish.id,type:'dish',name:dish.name,site:dish.site,price:dish.price});
  }
  if(actor.role==='security'&&entityWithinOrganization(world.entities,world.entities.entrada,actor.unit)){
    visible.push(...list(world,'invite'),...list(world,'access').filter(entry=>entry.site==='entrada'));
  }
  if(actor.role==='membership'){
    visible.push(...['member','family','agreement','invite'].flatMap(type=>list(world,type)));
    visible.push(...list(world,'entry').filter(entry=>entry.method==='Cuota simulada'));
  }
  const enrolled = new Set(visible.filter(entity=>entity.type==='enrollment').map(entity=>entity.member));
  for (const person of list(world,'member')) if(enrolled.has(person.id))visible.push({id:person.id,type:'member',name:person.name});
  const expenses=['ops','maintenance','cleaning'].includes(actor.role)?taskExpenses(world):null;
  const entities = Object.fromEntries(visible.map(entity=>{
    const {tableSession,member,...safe}=entity;
    if ((actor.role==='pos'||actor.role==='membership'||safe.type==='enrollment')&&member) safe.member=member;
    if (actor.role==='sports'&&safe.type==='session') {
      safe.enrolledCount=list(world,'enrollment').filter(enrollment=>enrollment.session===safe.id).length;
    }
    if(safe.type==='task'&&expenses?.has(safe.id))safe.recordedExpenses=expenses.get(safe.id);
    return [safe.id,safe];
  }));
  return {revision:world.revision,entities,events:world.events.filter(event=>Object.hasOwn(entities,event.subject))};
}

const actionTypes = {
  food:{previewDish:'dish',menu:'dish',pauseDish:'dish'},
  waiter:{table:'table',checkInDining:'dining',modify:'order',serve:'service',deliver:'order'},
  kitchen:{releaseOrder:'order',prepare:'order',ready:'order'},
  pos:{pay:'order'},
  sports:{cancel:'reservation',reschedule:'reservation',attend:'enrollment'},
  hr:{staff:'staff',payroll:'staff',advance:'task'},
  finance:{settle:'entry',approvePurchase:'purchase'},
  cleaning:{advance:'task'},
  maintenance:{advance:'task',serviceAsset:'asset'},
  security:{confirm:'observation',advance:'task'},
  purchase:{receive:'purchase',advance:'task'},
  events:{advance:'task',eventClose:'event',eventGuest:'event',eventTask:'event',cancel:'reservation',reschedule:'reservation'},
  ops:{advance:'task'}
};

export function participantCanAct(world,actor,role,action,data) {
  if (role!==actor.role) return false;
  if (role==='member') return memberCanAct(world,actor.member,role,action,data);
  const matches=(id,type)=>typeof id==='string' && world.entities[id]?.type===type && entityWithinOrganization(world.entities,world.entities[id],actor.unit);
  if (role==='manager') return ['budget','document'].includes(action) ||
    (action==='newUnit'&&matches(data.parent,'organization')) || (action==='approvePurchase'&&matches(data.id,'purchase'));
  if (role==='membership') return ['member','invite'].includes(action)||
    (action==='dues'&&typeof data.id==='string'&&world.entities[data.id]?.type==='member');
  if (role==='events') {
    const dishAllowed=!data.dish||(world.entities[data.dish]?.type==='dish'&&!world.entities[data.dish].paused);
    if(action==='event')return matches(data.site,'site')&&dishAllowed;
    if(action==='quoteWedding')return matches(data.id,'eventRequest')&&dishAllowed;
    if(action==='reserve')return matches(data.site,'site');
    if(action==='reschedule'&&!matches(data.site,'site'))return false;
  }
  if (role==='ops'&&action==='assign')return matches(data.id,'task')&&matches(data.staff,'staff');
  if (role==='sports' && action==='reserve') return matches(data.site,'site');
  if (role==='sports' && action==='schedule') return matches(data.site,'site')&&matches(data.staff,'staff');
  if (role==='sports' && action==='reschedule' && !matches(data.site,'site')) return false;
  if (role==='pos' && action==='close') return matches(data.site,'site');
  if (role==='waiter' && action==='order') return !data.member&&!data.dining&&matches(data.table,'table')&&
    Array.isArray(data.lines)&&data.lines.every(line=>matches(line?.id,'dish'));
  if (role==='food' && action==='advance') return matches(data.id,'task');
  if (role==='security' && action==='access') return matches('entrada','site');
  if (role==='security' && action==='observe') return matches(data.camera,'camera')||matches(data.camera,'sensor');
  if (role==='purchase'&&action==='supplier') return true;
  if (role==='purchase'&&action==='purchase') return matches(data.stock,'stock') &&
    (!data.supplier||data.supplier==='supplier1'||matches(data.supplier,'supplier'));
  if (role==='purchase'&&action==='transferStock') return matches(data.stock,'stock')&&matches(data.site,'site');
  if (role==='hr' && action==='hireStaff') return matches(data.unit,'organization');
  if (role==='hr' && action==='scheduleShift') return matches(data.staff,'staff')&&matches(data.site,'site');
  if (role==='hr' && action==='shiftAttendance') return matches(data.id,'shift')&&matches(world.entities[data.id].staff,'staff');
  if (role==='hr' && action==='assign') return matches(data.id,'task')&&matches(data.staff,'staff');
  if (role==='finance' && action==='close') return true;
  if (role==='finance' && action==='advance') return matches(data.id,'task')&&world.entities[data.id].department==='Contabilidad';
  if (role==='finance' && action==='journal') {
    const event=data.event||world.entities[data.task]?.event;
    return (!data.budget||matches(data.budget,'budget'))&&(!data.task||matches(data.task,'task'))&&
      (!event||matches(event,'event'));
  }
  if (['cleaning','maintenance','ops'].includes(role)&&action==='task') return matches(data.site,'site')&&
    (!data.assignee||matches(data.assignee,'staff'))&&(!data.asset||matches(data.asset,'asset'));
  const type = actionTypes[role]?.[action];
  return typeof type==='string' && matches(data.id,type);
}
