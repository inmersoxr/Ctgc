import {referenceTypes} from './core-types.mjs';

const relationships = {
  site:'located_in', parent:'reports_to', unit:'operated_by', member:'belongs_to_member',
  familyId:'belongs_to_family', bookedBy:'booked_by', order:'for_order', table:'for_table',
  task:'for_task', event:'for_event', reservation:'for_reservation', purchase:'for_purchase',
  session:'for_session', tee:'for_tee', dining:'for_dining', asset:'for_asset',
  invite:'for_invitation', source:'derived_from', observation:'for_observation', assignee:'assigned_to',
  staff:'for_staff', stock:'for_stock', targetStock:'to_stock', budget:'for_budget', supplier:'from_supplier', closed:'settled_in'
};
const ref = e => ({namespace:'ctgc:'+e.type,key:e.id});

export function operationBatch(before, after) {
  const event = after.events[0];
  const observation = event.action==='observe' ? after.entities[event.subject] : null;
  const entities = new Map();
  const mapEntity = entity => {
    const {id,type,name,tableSession,...state} = entity;
    return {
      ...ref(entity),
      type:Object.hasOwn(referenceTypes,type) ? referenceTypes[type] : type[0].toUpperCase()+type.slice(1),
      attributes:{name,...(referenceTypes[type] ? {} : {provenance:'CTGC · escenario de demostración'})},
      state:JSON.parse(JSON.stringify(state))
    };
  };
  const relations = [];
  for (const entity of Object.values(after.entities)) {
    if (JSON.stringify(before.entities[entity.id]) === JSON.stringify(entity)) continue;
    entities.set(entity.id,mapEntity(entity));
    for (const [field,type] of Object.entries(relationships)) {
      const target = after.entities[entity[field]];
      if (!target || target.id===entity.id || before.entities[entity.id]?.[field] === target.id) continue;
      if (!entities.has(target.id)) entities.set(target.id,mapEntity(target));
      relations.push({source:ref(entity),target:ref(target),type});
    }
  }
  return {
    request_id:event.id,source:'ctgc-demo-operations',evidence_kind:observation?'observation':'asserted',
    provenance:{revision:event.revision,action:event.action,role:event.role,
      ...(event.actor?{participant:event.actor}:{}),
      ...(observation?{simulated:true,source:observation.source,observed_at:observation.at,confidence:observation.confidence}:{})},
    entities:[...entities.values()],relations
  };
}
