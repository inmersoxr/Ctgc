export function projectionNamespace(namespace,generation) {
  return generation?'ctgc:practice:'+generation+':'+namespace:namespace;
}

export function queueProjection(sql,batch,generation) {
  const reference=entry=>({...entry,namespace:projectionNamespace(entry.namespace,generation)});
  const projection=generation?{...batch,request_id:crypto.randomUUID(),provenance:{...batch.provenance,practice_generation:generation,action_request:batch.request_id},
    entities:batch.entities.map(reference),relations:batch.relations.map(relation=>({...relation,
      source:reference(relation.source),target:reference(relation.target)}))}:batch;
  sql.exec('INSERT INTO outbox(payload) VALUES (?)',JSON.stringify(projection));
}
