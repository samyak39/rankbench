import test from 'node:test'
import assert from 'node:assert/strict'
import {library} from './data.mjs'
import {metrics,bootstrap,build,evaluate,sweep} from './engine.mjs'

const index=build(library)
const ids=rows=>rows.map(r=>r.id)
const small={
  docs:[{id:'x',title:'Green',text:'blue'},{id:'y',title:'Blue',text:'green'}],
  queries:[{q:'green',rel:{x:3}}]
}
test('perfect and reversed rankings use exponential gain',()=>{
  const rows=[{id:'a'},{id:'b'}], rel={a:3,b:1}
  assert.deepEqual(metrics(rows,rel,2),{ndcg:1,recall:1,mrr:1})
  assert.equal(metrics(rows.reverse(),rel,1).ndcg,1/7)
})
test('unjudged documents count as zero and cutoff affects recall',()=>{
  const rows=[{id:'x'},{id:'a'},{id:'b'}]
  const r=metrics(rows,{a:3,b:1},2)
  assert.equal(r.recall,.5)
  assert.equal(r.mrr,.5)
  assert.deepEqual(metrics([],{a:3},1),{ndcg:0,mrr:0,recall:0})
  assert.throws(()=>metrics(rows,{a:3},0))
})
test('title weight breaks ties, IDs order exact ties',()=>{
  const db=build(small)
  assert.deepEqual(ids(db.rank('blue',{title:1}).bm25),['x','y'])
  assert.deepEqual(ids(db.rank('blue',{title:2}).bm25),['y','x'])
})
test('normalizes Unicode and repeated words',()=>{
  const db=build(small)
  assert.deepEqual(db.rank('ＧＲＥＥＮ green'),db.rank('green'))
})
test('trigram similarity can retrieve misspellings with no word hits',()=>{
  const r=index.rank('continous batchng')
  assert.equal(r.bm25.length,0)
  assert.equal(r.trigram[0].id,'batch')
  assert.equal(r.fusion[0].id,'batch')
  assert.ok(r.trigram.every(x=>x.trigram>0&&x.trigram<=1+1e-10))
})
test('BM25 term contributions sum to the document score',()=>{
  for(const row of index.rank('cache keys repeated prompts').bm25)
    assert.equal(row.bm25,row.parts.reduce((s,x)=>s+x.gain,0))
})
test('fusion endpoints reproduce each ranking including missing hits',()=>{
  for(const {q} of library.queries) {
    assert.deepEqual(ids(index.rank(q,{weight:0}).fusion),ids(index.rank(q).bm25))
    assert.deepEqual(ids(index.rank(q,{weight:1}).fusion),ids(index.rank(q).trigram))
  }
})
test('paired bootstrap preserves constant differences and is reproducible',()=>{
  assert.deepEqual(bootstrap([.25,.25]),[.25,.25])
  assert.deepEqual(bootstrap([1,0,-.5]),bootstrap([1,0,-.5]))
})
test('optimized sweep agrees with independent rankings for every weight',()=>{
  const trials=sweep(index,{k:3})
  assert.equal(trials.length,11)
  for (const {weight,score} of trials)
    assert.equal(score,evaluate(index,{k:3,weight}).scores.fusion.ndcg)
})
test('handles weird object keys without treating inherited properties as judgments',()=>{
  assert.equal(metrics([{id:'constructor'}],{x:2},1).ndcg,0)
  assert.equal(metrics([{id:'__proto__'}],{['__proto__']:1},1).ndcg,1)
})
test('invalid judgments and tuning values fail early',()=>{
  for(const rel of [{x:0},{x:4},{z:1},{}])
    assert.throws(()=>build({...small,queries:[{q:'green',rel}]}))
  assert.throws(()=>build({...small,docs:[small.docs[0],small.docs[0]]}))
  assert.throws(()=>index.rank('a',{weight:1.1}))
  assert.throws(()=>index.rank('a',{k1:NaN}))
})

// Command-line checks use an isolated input directory for each test.
import {spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

test('CLI prints a report even when the configured gate fails',t=>{
  const dir=mkdtempSync(join(tmpdir(),'benchmark-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const input=join(dir,'input.json'), settings=join(dir,'config.json')
  writeFileSync(input,JSON.stringify(library))
  writeFileSync(settings,JSON.stringify({"minimum": 1}))
  const run=(...args)=>spawnSync(process.execPath,['cli.mjs',input,...args],{encoding:'utf8'})
  assert.equal(run().status,0)
  const fail=run(settings)
  assert.equal(fail.status,1)
  assert.ok(JSON.parse(fail.stdout))
  writeFileSync(input,'{invalid')
  assert.equal(run().status,2)
})
