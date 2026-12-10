import assert from 'node:assert/strict';
import test from 'node:test';
import {coreClient} from '../server/entity-core.mjs';
import {referenceBatches,referenceTopology,importReferenceTopology} from '../server/core-scenario.mjs';

const environment={
  CTGC_ENTITY_ORIGIN:'https://core.example.invalid',
  CTGC_ENTITY_TOKEN:'fixture-token',
  CTGC_ENTITY_SPACE:'ctgc-fixture'
};

test('reference import projects only stable, reference entity keys and relationships',()=>{
  const topology=referenceTopology();
  const keys=new Set(topology.entities.map(record=>record.key));
  assert.ok(keys.has('ctgc')&&keys.has('restaurant-hoyo')&&keys.has('cam-tenis'));
  assert.ok(!keys.has('m1')&&!keys.has('ledger0'));
  for(const {source,target} of topology.relations)assert.ok(keys.has(source.key)&&keys.has(target.key));
  const initial=referenceBatches(topology,environment.CTGC_ENTITY_SPACE);
  assert.deepEqual(initial,referenceBatches(referenceTopology(),environment.CTGC_ENTITY_SPACE));
  assert.notEqual(initial[0].request_id,referenceBatches(topology,'other-space')[0].request_id);
});

test('workspace guard rejects a credential for a different Core space before any write',async()=>{
  const calls=[];
  const client=coreClient(environment,async(url,options)=>{
    calls.push([url.pathname,options.method]);
    return Response.json({space:'different-space'});
  });
  await assert.rejects(importReferenceTopology(client,environment.CTGC_ENTITY_SPACE),/espacio distinto/);
  assert.deepEqual(calls,[['/v1/context/status','GET']]);
});

test('uses CONECTA-shaped acknowledgments and reads the imported relationship back',async()=>{
  const known=new Set();
  const received=[];
  const client=coreClient(environment,async(url,options)=>{
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer fixture-token');
    if(url.pathname==='/v1/context/status')return Response.json({space:environment.CTGC_ENTITY_SPACE});
    if(url.pathname==='/v1/entities/core-direction/graph'){
      assert.equal(received.at(-1).relations.length>0,true);
      return Response.json({edges:[{source_id:'core-direction',target_id:'core-ctgc',type:'reports_to'}]});
    }
    assert.equal(url.pathname,'/v1/entityization');
    const batch=JSON.parse(options.body);
    received.push(batch);
    for(const entity of batch.entities)known.add(entity.key);
    for(const relation of batch.relations)assert.ok(known.has(relation.source.key)&&known.has(relation.target.key));
    return Response.json({entities:batch.entities.map(e=>'core-'+e.key),relations:batch.relations.map((_,index)=>'relation-'+index)});
  });
  const {entities,relations}=referenceTopology();
  assert.deepEqual(await importReferenceTopology(client,environment.CTGC_ENTITY_SPACE),{entities:entities.length,relations:relations.length});
});
