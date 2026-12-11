import {blocked,dishAvailable,list,participantsFor,reservationAlternatives} from '../src/world.mjs';

const publicSite = site => ['Deportes','Golf','Hípica','Bienestar','Gastronomía','Eventos'].includes(site?.category)||
  ['club','juegos'].includes(site?.id);
const personalTypes = new Set(['reservation','teeInvite','dining','enrollment','notice','invite','eventRequest','review','entry','order']);
const memberActions = new Set(['reserve','tee','teeReply','dining','rescheduleDining','cancelAgenda','checkInDining','cancel','reschedule',
  'enroll','invite','order','service','weddingRequest','acceptWedding','tablePay','previewDish','review','requestBill']);

export function memberCanAct(world,memberId,role,action,data) {
  if (role!=='member'||!memberActions.has(action)) return false;
  if (action==='previewDish') return world.entities[data.id]?.type==='dish';
  if (action==='service') {
    return list(world,'order').some(order=>order.member===memberId&&order.table===data.table&&!['Liquidado','Cancelado'].includes(order.state))
      || list(world,'dining').some(reservation=>reservation.member===memberId&&reservation.table===data.table&&reservation.state==='Llegó');
  }
  return true;
}

export function memberWorld(world,memberId) {
  const familiar = new Set(participantsFor(world,memberId).map(person=>person.id));
  const personal = entity => {
    if (['order','invite','review','entry','eventRequest'].includes(entity.type)) return entity.member===memberId;
    return familiar.has(entity.member)||entity.bookedBy===memberId||
      (entity.type==='dining'&&entity.participants?.includes(memberId));
  };
  const invitations=list(world,'teeInvite').filter(invite=>invite.member===memberId||invite.bookedBy===memberId);
  const teeIds=new Set(invitations.map(invite=>invite.tee));
  const orders=new Set(list(world,'order').filter(personal).map(order=>order.id));
  const classes=list(world,'session').filter(activity=>publicSite(world.entities[activity.site]));
  const teachers=new Set(classes.map(activity=>activity.staff));
  const selected={};
  function put(entity) { selected[entity.id]=entity; }
  for(const entity of Object.values(world.entities)){
    const {id,type,name}=entity;
    if(type==='site'&&publicSite(entity)){
      put({id,type,name,category:entity.category,capacity:entity.capacity});
      if(blocked(world,id)) put({id:'closure-'+id,type:'task',site:id,blocking:true,state:'En curso'});
    }
    if(type==='member'){
      if(familiar.has(id))put(entity);
      else if(entity.state==='Activa')put({id,type,name,state:entity.state});
    }
    if(type==='family'&&entity.member===memberId)put(entity);
    if(type==='dish'&&publicSite(world.entities[entity.site])){
      put({id,type,name,site:entity.site,station:entity.station,price:entity.price,recipe:entity.recipe,description:entity.description,category:entity.category,image:entity.image,vegetarian:entity.vegetarian,
        paused:entity.paused,available:dishAvailable(world,entity)});
    }
    if(type==='table'&&publicSite(world.entities[entity.site]))put({id,type,name,site:entity.site,capacity:entity.capacity});
    if(type==='staff'&&teachers.has(id))put({id,type,name});
    if(type==='event'&&publicSite(world.entities[entity.site])){
      put(entity.member===memberId?entity:{id,type,name,site:entity.site,start:entity.start,end:entity.end,state:entity.state});
    }
    if(type==='agreement'||type==='academy'||classes.includes(entity))put(entity);
    if(personalTypes.has(type)&&personal(entity)){
      if(type==='reservation'&&entity.state==='Afectada')put({...entity,alternatives:reservationAlternatives(world,entity)});
      else if(type==='dining'&&entity.member!==memberId)put({...entity,participants:entity.participants?.filter(id=>familiar.has(id))});
      else put(entity);
    }
    if(type==='tee'&&(personal(entity)||teeIds.has(id)))put(entity);
    if(['service','receipt'].includes(type)&&orders.has(entity.order))put(entity);
  }
  const ingredients=new Set(Object.values(selected).filter(entity=>entity.type==='dish').flatMap(dish=>Object.keys(dish.recipe)));
  for(const id of ingredients) if(world.entities[id])put({id,type:'stock',name:world.entities[id].name});
  return {revision:world.revision,entities:selected,events:world.events.filter(event=>
    event.actor===memberId || (Object.hasOwn(selected,event.subject)&&personal(selected[event.subject])))};
}
