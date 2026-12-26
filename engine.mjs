/** Field-weighted BM25, typo-tolerant trigrams and weighted reciprocal rank fusion. */
export const defaults = {k1:1.2,b:0.75,title:2,weight:0.5,k:5}
export const methods = ['bm25','trigram','fusion']
const words = text=>text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? []
function grams(tokens) {
  const features = []
  for (const t of tokens) {
    const padded = Array.from('^'+t+'$')
    for (let i=0;i<padded.length-2;i++) features.push(padded.slice(i,i+3).join(''))
  }
  return features
}
function counts(tokens) {
  const map = new Map()
  for (const term of tokens) map.set(term,(map.get(term)??0)+1)
  return map
}
function check(v,msg) { if (!v) throw Error(msg) }
const valid = s=>typeof s==='string' && s.length<=600 && s.trim().length

export function build({docs,queries}) {
  check(Array.isArray(docs)&&docs.length&&docs.length<=1500,'Provide 1–1500 docs')
  check(Array.isArray(queries)&&queries.length&&queries.length<=100,'Provide 1–100 judged queries')
  const ids = new Set(), df = new Map(), gd = new Map()
  let length = 0, chars = 0
  const rows = docs.map(({id,title,text})=>{
    check(valid(id)&&!ids.has(id)&&valid(title)&&typeof text==='string','Invalid document or duplicate ID')
    check((chars+=text.length+title.length)<=500000,'Maximum 500k text characters')
    ids.add(id)
    const h = words(title), b = words(text), all=h.concat(b)
    length += all.length
    const tri = counts(grams(all))
    for (const t of new Set(all)) df.set(t,(df.get(t)??0)+1)
    for (const t of tri.keys()) gd.set(t,(gd.get(t)??0)+1)
    return {id,title,text,len:all.length,head:counts(h),body:counts(b),tri}
  })
  const seen = new Set()
  for (const {q,rel} of queries) {
    check(valid(q)&&!seen.has(q)&&rel&&typeof rel==='object'&&!Array.isArray(rel),'Check query text and rel')
    seen.add(q)
    check(Object.keys(rel).every(id=>ids.has(id)&&[0,1,2,3].includes(rel[id])),'Unknown document or grade outside 0–3')
    check(Object.values(rel).some(x=>x>0),'Each query needs a positive grade')
  }
  const vector = map=>{
    const v = new Map()
    let ss = 0
    for (const [t,c] of map) {
      const w = (1+Math.log(c))*(1+Math.log((1+docs.length)/(1+(gd.get(t)??0))))
      v.set(t,w)
      ss += w*w
    }
    for (const [t,w] of v) v.set(t,w/Math.sqrt(ss))
    return v
  }
  for (const row of rows) row.tri=vector(row.tri)
  const avg = length / rows.length || 1
  function rank(q, options={}) {
    const cfg = {...defaults,...options}
    check([cfg.weight,cfg.b].every(n=>Number.isFinite(n)&&n>=0&&n<=1) &&
      [cfg.title,cfg.k1].every(n=>Number.isFinite(n)&&n>0&&n<=100),'Check tuning values')
    const terms = new Set(words(q)), query = vector(counts(grams([...terms])))
    const scored = rows.map(row=>{
      let bm25=0, trigram=0
      const parts=[]
      for (const t of terms) {
        const tf = (row.head.get(t)??0)*cfg.title+(row.body.get(t)??0)
        if (!tf) continue
        const freq = df.get(t)
        const idf = Math.log(1+(rows.length-freq+.5)/(freq+.5))
        const gain = idf*tf*(cfg.k1+1)/(tf+cfg.k1*(1-cfg.b+cfg.b*row.len/avg))
        bm25+=gain
        parts.push({term:t,gain})
      }
      for (const [t,w] of query) trigram+=w*(row.tri.get(t)??0)
      return {id:row.id,title:row.title,text:row.text,bm25,trigram,parts}
    })
    const top = key=>scored.filter(r=>r[key]>0).sort((a,b)=>b[key]-a[key]||(a.id<b.id?-1:1))
    const bm25=top('bm25'), trigram=top('trigram')
    bm25.forEach((r,i)=>r.wordRank=i+1)
    trigram.forEach((r,i)=>r.gramRank=i+1)
    for (const r of scored) r.fusion = fusedScore(r,cfg.weight)
    return {bm25,trigram,fusion:top('fusion')}
  }
  return {rank, queries, size:rows.length}
}

export function metrics(results, rel, k) {
  check(Number.isInteger(k)&&k>0,'Use a positive cutoff')
  const grades=results.slice(0,k).map(r=>Object.hasOwn(rel,r.id)?rel[r.id]:0)
  const ideal=Object.values(rel).filter(g=>g>0).sort((a,b)=>b-a)
  const dcg=arr=>arr.slice(0,k).reduce((s,g,i)=>s+(2**g-1)/Math.log2(i+2),0)
  const first=grades.findIndex(g=>g>0)
  return {ndcg:ideal.length?dcg(grades)/dcg(ideal):0,mrr:first<0?0:1/(first+1),
    recall:ideal.length?grades.filter(g=>g>0).length/ideal.length:0}
}

export function evaluate(index, options={}) {
  const k=options.k??defaults.k
  const rows=index.queries.map(({q,rel})=>{
    const ranks=index.rank(q, options)
    return {q,...Object.fromEntries(methods.map(m=>[m,metrics(ranks[m],rel,k)]))}
  })
  const scores={}
  for (const m of methods) {
    scores[m]={}
    for (const key of ['ndcg','mrr','recall']) scores[m][key]=rows.reduce((s,r)=>s+r[m][key],0)/rows.length
  }
  const differences=rows.map(r=>r.fusion.ndcg-r.bm25.ndcg)
  return {k,rows,scores,interval:bootstrap(differences)}
}

// Resample matched query differences with replacement, reproducibly.
export function bootstrap(diff, trials=1000) {
  let state=42
  const sample=Array.from({length:trials},()=>{
    let s=0
    for(let i=0;i<diff.length;i++) {
      state=(Math.imul(1664525,state)+1013904223)>>>0
      s+=diff[Math.floor(state/4294967296*diff.length)]
    }
    return s/diff.length
  }).sort((a,b)=>a-b)
  return [sample[Math.floor(.025*trials)],sample[Math.floor(.975*trials)]]
}

function fusedScore(row, weight) {
  const lexical = row.wordRank ? (1-weight)/(10+row.wordRank) : 0
  const fuzzy = row.gramRank ? weight/(10+row.gramRank) : 0
  return lexical + fuzzy
}

// Compute the two base rankings just once per query, then rescore the union.
export function sweep(index, options={}) {
  const k = options.k ?? defaults.k
  const trials = Array.from({length:11},(_,i)=>({weight:i/10,score:0}))
  for (const {q,rel} of index.queries) {
    const candidates = index.rank(q,{...options,weight:0.5}).fusion
    for (const trial of trials) {
      const rows = candidates.map(r=>({id:r.id,score:fusedScore(r,trial.weight)}))
      const ranked = rows.filter(r=>r.score>0).sort((a,b)=>b.score-a.score||(a.id<b.id?-1:1))
      trial.score += metrics(ranked,rel,k).ndcg
    }
  }
  return trials.map(r=>({...r,score:r.score/index.queries.length}))
}
