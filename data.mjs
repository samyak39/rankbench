// Original, deliberately small corpus of engineering notes with graded judgments.
const entries=[
  ['kv','Paged KV cache','Store attention keys and values in token blocks. Reserving cache pages limits concurrent requests.'],
  ['prefix','Prefix caching','Repeated system prompts can share previously computed keys and values across requests.'],
  ['batch','Continuous batching','Refill idle decoder slots at every step to keep short requests moving.'],
  ['prefill','Chunked prefill','Split a long prompt across scheduler iterations to reduce stalls in decoding.'],
  ['first','Time to first token','Measure the elapsed time from arrival through queueing and prefill to the first generated token.'],
  ['queue','Queue admission','Check estimated memory before admitting requests. Record rejected prompts separately from latency.'],
  ['decode','Decode throughput','Count generated output tokens over elapsed time, including idle gaps and queueing.'],
  ['rank','Reciprocal rank fusion','Merge ordered lists by summing reciprocal positions with a constant offset.'],
  ['lex','BM25 scoring','Reward rare words while controlling term frequency saturation and document length normalization.'],
  ['typo','Character trigrams','Match misspelled words using overlapping groups of three characters.'],
  ['recall','Retrieval recall','Divide relevant documents found at a cutoff by the total number of relevant documents.'],
  ['ndcg','Normalized discounted gain','NDCG uses graded relevance labels and discounts documents at lower positions.'],
  ['trace','Tracing inference calls','Capture parent and child spans in an OpenTelemetry trace for each request.'],
  ['self','Exclusive span duration','Subtract the union of overlapping child time intervals to compute parent self time.'],
  ['cost','Token spend','Multiply input and output usage by separate model prices to estimate inference cost.'],
  ['agent','Agent evaluation','A patch should fix its target test while preserving passing regression tests.'],
  ['reg','Paired regression checks','Join two model runs by task ID. Report new failures even when pass rates stay constant.'],
  ['adapter','Low rank adaptation','Freeze the language model and train small LoRA matrices to reduce trainable parameters.'],
  ['mask','Prompt masking','Ignore instruction tokens in the loss when training on completion targets.'],
  ['drift','Catastrophic forgetting','Evaluate the original and target corpora after adaptation to measure lost capabilities.'],
  ['ci','Continuous integration','Run unit tests on pushes and pull requests across Python versions.'],
  ['image','Container builds','Pin base image versions in Dockerfiles to reproduce environments and cache dependencies.'],
  ['retry','Retry policy','Apply exponential backoff with jitter and a fixed retry budget to transient failures.'],
  ['latency','Tail latency','Sort request durations and report a high percentile to expose slow outliers.']
]
export const library={
  docs:entries.map(([id,title,text])=>({id,title,text})),
  queries:[
    ['continous batchng',{batch:3,prefill:1}],
    ['cache keys repeated prompts',{prefix:3,kv:2}],
    ['time first token prefill',{first:3,prefill:2,latency:1}],
    ['merge ranked lists',{rank:3}],
    ['retrival recal',{recall:3}],
    ['document length scoring',{lex:3}],
    ['relevance at lower positions',{ndcg:3,rank:1}],
    ['overlap child spans',{self:3,trace:2}],
    ['token usage prices',{cost:3}],
    ['new failures regression tests',{reg:3,agent:2,ci:1}],
    ['training loss on prompts',{mask:3}],
    ['LoRA adaptation forgetting',{drift:3,adapter:2}],
    ['container dockerfile cache',{image:3}],
    ['backoff retry',{retry:3}],
    ['limiting memory before admission',{queue:3,kv:1}],
    ['output throughput',{decode:3,first:1}]
  ].map(([q,rel])=>({q,rel}))
}
