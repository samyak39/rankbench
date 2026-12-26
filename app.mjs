import {defaults,methods,build,evaluate,metrics,sweep} from './engine.mjs'
import {library} from './data.mjs'
import {$,escape as esc,bind,saveJSON} from './common.mjs'
let index,data,report,selection,custom='',method='fusion',config={...defaults}
const titles={bm25:'BM25',trigram:'Trigram',fusion:'Fusion'}
const colors=['#bb632f','#747496','#176c50']
const fixed=n=>n.toFixed(3)
const signed=n=>(n>0?'+':'')+fixed(n)
const tone=n=>n===0?'muted':n>0?'good':'bad'
const controls=[['weight','Trigram share',0,1,.05],['title','Title boost',1,6,.5],
  ['k1','Term saturation',.1,2.5,.1],['b','Length penalty',0,1,.05]]
$('tuning').innerHTML=controls.map(([k,name,min,max,step])=>`<label class="control"><span class="spread">${name}<output id="v-${k}"></output></span><input aria-label="${name}" id="${k}" type="range" min="${min}" max="${max}" step="${step}"></label>`).join('')
for(const [key] of controls) $(key).onchange=()=>{config[key]=+$(key).value;refresh()}
for(const [key] of controls) $(key).oninput=()=>$('v-'+key).textContent=$(key).value
$('cut').onchange=()=>{config.k=+$('cut').value;refresh()}

function board() {
  const {scores,interval,k}=report
  const gain=scores.fusion.ndcg-scores.bm25.ndcg
  $('board').innerHTML=methods.map((m,i)=>{
    const row=scores[m]
    return `<div class="score"><h3><i class="dot" style="color:${colors[i]}"></i>${titles[m]}</h3>
     <div class="spread"><strong>${fixed(row.ndcg)}</strong><small>nDCG@${k}</small></div>
     <div class="meter"><i style="width:${row.ndcg*100}%;background:${colors[i]}"></i></div>
     <div class="spread"><small>MRR ${fixed(row.mrr)}</small><small>Recall ${fixed(row.recall)}</small></div></div>`
  }).join('')
  $('delta').innerHTML=`<b class="${tone(gain)}">Fusion vs. BM25 · ${signed(gain)} nDCG</b>
    <span>95% paired bootstrap interval [${interval.map(signed).join(', ')}] · 1,000 draws</span>`
}
function queries() {
  const changes=report.rows.map((r,i)=>({i,q:r.q,d:r.fusion.ndcg-r.bm25.ndcg}))
  const sort=$('sort').value
  if(sort!=='original') changes.sort((a,b)=>sort==='loss'?a.d-b.d:b.d-a.d)
  $('queries').innerHTML=changes.map(({q,i,d})=>`<button class="${i===selection&&!custom?'selected':''}" data-id="${i}"><span>${esc(q)}</span><span class="mono ${tone(d)}">${signed(d)}</span></button>`).join('')
}
function grade() {
  const rel=data.queries[selection].rel
  $('grade').value=Object.hasOwn(rel,$('doc').value)?rel[$('doc').value]:0
}
function inspect() {
  const {q,rel}=data.queries[selection]
  $('q').value=custom||q
  $('restore').hidden=!custom
  const ranks=index.rank(custom||q,config)
  const results=ranks[method].slice(0,config.k)
  $('check').textContent=custom?'Exploratory query. Benchmark scores stay fixed until you add a positive judgment.':
    `${Object.values(rel).filter(x=>x>0).length} relevant documents · Expand any result to inspect how it ranked.`
  $('methods').innerHTML=methods.map(m=>`<button class="${m===method?'on':''}" data-method="${m}">${titles[m]}${custom?'':' · '+fixed(metrics(ranks[m],rel,config.k).ndcg)}</button>`).join('')
  $('list').innerHTML=results.map((r,i)=>{
    const g=!custom&&Object.hasOwn(rel,r.id)?rel[r.id]:0
    const terms=r.parts.map(p=>`<span class="chip">${esc(p.term)} +${fixed(p.gain)}</span>`).join('')
    return `<details ${i===0?'open':''}><summary><span class="mono muted">${String(i+1).padStart(2,'0')}</span>${esc(r.title)}
     <span class="${g?'good':'muted'}">${custom?'Unjudged':'Grade '+g}</span></summary>
     <p>${esc(r.text)}</p><div class="row"><span class="chip">BM25 #${r.wordRank??'—'} · ${fixed(r.bm25)}</span>
     <span class="chip">Trigram #${r.gramRank??'—'} · ${fixed(r.trigram)}</span><span class="chip">RRF ${r.fusion.toFixed(5)}</span></div>
     <p>BM25 term contributions</p><div class="row">${terms||'<small>No exact term matches.</small>'}<button data-grade="${esc(r.id)}">Edit grade</button></div></details>`
  }).join('')||'<p class="padded">No matching documents. Try a different query or switch to trigrams.</p>'
  $('doc').value=results[0]?.id??data.docs[0].id
  $('judgement').textContent=custom?'Set a positive grade to add this query.':''
  if(custom) $('grade').value='0'
  else grade()
}
function refresh(){
  $('cut').value=config.k
  for(const [key] of controls) {
    $(key).value=config[key]
    $('v-'+key).textContent=config[key]
  }
  report=evaluate(index,config)
  $('swept').hidden=true
  board();queries();inspect()
}
function load(doc,name) {
  const next=build(doc)
  index=next
  data=doc
  selection=0
  custom=''
  method='fusion'
  $('corpus').textContent=`${name.slice(0,20)} · ${index.size} docs · ${index.queries.length} queries`
  $('doc').replaceChildren(...data.docs.map(d=>new Option(d.title,d.id)))
  refresh()
}
$('sort').onchange=queries
$('queries').onclick=e=>{
  const row=e.target.closest('[data-id]')
  if(row){selection=+row.dataset.id;custom='';queries();inspect()}
}
$('methods').onclick=e=>{if(e.target.dataset.method){method=e.target.dataset.method;inspect()}}
$('restore').onclick=()=>{custom='';queries();inspect()}
$('search').onsubmit=e=>{
  e.preventDefault()
  const q=$('q').value.trim()
  const match=data.queries.findIndex(r=>r.q===q)
  custom=match<0?q:''
  if(match>=0) selection=match
  queries();inspect()
}
$('doc').onchange=()=>custom?$('grade').value=0:grade()
$('list').onclick=e=>{
  const id=e.target.dataset.grade
  if(id){ $('doc').value=id; $('doc').onchange(); $('grade').focus() }
}
$('update').onclick=()=>{
  const rel={...(custom?{}:data.queries[selection].rel),[$('doc').value]:+$('grade').value}
  const changed=structuredClone(data)
  if(custom) changed.queries.push({q:custom,rel})
  else changed.queries[selection].rel=rel
  try{
    const next=build(changed)
    index=next
    data=changed
    if(custom)selection=data.queries.length-1
    custom=''
    $('corpus').textContent=`Edited · ${index.size} docs · ${index.queries.length} queries`
    refresh()
    $('judgement').textContent='Judgment saved in this tab.'
  }catch(err){$('judgement').textContent=err.message}
}
$('download').onclick=()=>saveJSON(data,'judgments.json')
$('sweep').onclick=()=>{
  const trials=sweep(index,config)
  const best=trials.sort((a,b)=>b.score-a.score)[0]
  $('swept').hidden=false
  $('swept').innerHTML=`<p>Highest sample nDCG: ${fixed(best.score)} at ${best.weight*100}% trigrams. Validate on separate queries before choosing a weight.</p><button id="apply">Apply best weight</button>`
  $('apply').onclick=()=>{config.weight=best.weight;refresh()}
}
function reset(){config={...defaults};$('sort').value='original';load(structuredClone(library),'Sample')}
bind('rankbench',()=>library,load,reset,()=>({config,...report}))
reset()
