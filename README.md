# RankBench

[Open the search lab](https://samyak39.github.io/rankbench.html) · [Ranking engine](engine.mjs) · [Example corpus](data.mjs) · [Tests](test.mjs)

Search for **continous batchng**. Both words are misspelled. BM25 finds no exact matches, but character trigrams recover the intended document. Inspect the top hit, tune the mix, then check whether the change hurts other queries.

RankBench compares three retrieval methods over the same judgments. It shows per-term BM25 contributions, ranks, aggregate metrics, query-level regressions and a paired bootstrap interval. The browser can edit relevance grades and export the updated dataset for the CLI.

## Run locally

Requires Node.js 22+. Python 3 serves the optional local UI. No dependencies or API keys are needed.

```sh
git clone https://github.com/samyak39/rankbench.git
cd rankbench
node cli.mjs > baseline.json
npm start
```

Open [localhost:8080](http://127.0.0.1:8080). Switch to **Biggest losses**, then adjust title boost or trigram share. Try a new query and apply a positive grade to add it to the benchmark. Use **Save dataset** to keep edits across reloads.

## Example result

For the bundled 24 documents and 16 hand-judged queries, at cutoff 5 with equal fusion weights, the CLI reports the following macro averages.

| Method | nDCG@5 | MRR@5 | Recall@5 |
| --- | ---: | ---: | ---: |
| BM25 | 0.851 | 0.875 | 0.792 |
| Trigram | 0.989 | 1.000 | 0.948 |
| Fusion | 0.990 | 1.000 | 0.948 |

The mean paired nDCG gain of fusion over BM25 is +0.139. The seeded percentile interval is [+0.016, +0.311] from 1,000 resamples. This deliberately small example includes typos and uses incomplete judgments. Validate tuning on held-out queries before making a production decision.

## Add a regression check

Save a file called `corpus.json` in this format.

```json
{
  "docs": [
    {"id":"a","title":"Queueing","text":"Requests wait for a batch slot."},
    {"id":"b","title":"Prefill","text":"Read input tokens before decoding."}
  ],
  "queries":[{"q":"batch slot","rel":{"a":3,"b":0}}]
}
```

```sh
printf '%s\n' '{"weight":0.5,"title":2,"k1":1.2,"b":0.75,"k":5,"minimum":0.85}' > options.json
node cli.mjs corpus.json options.json > report.json
```

A fusion nDCG below `minimum` returns exit code 1 with a complete report. Invalid data returns code 2. Use unique IDs and queries, integer grades 0–3, and at least one positive document per query. Unjudged hits count as zero.

## Under the hood

1. Normalize Unicode with NFKC, lowercase, tokenize, then build document frequency tables and per-document term counts.
2. BM25 combines boosted title counts with body counts, using original document lengths. Padded per-word character trigrams use log term frequency, smoothed IDF and cosine similarity.
3. Weighted reciprocal rank fusion sums `(1 − w)/(10 + word rank)` and `w/(10 + trigram rank)`. Missing hits contribute zero. Ties break by document ID. The 11-weight sweep reuses the base rankings for each query.
4. nDCG uses exponential gain and logarithmic discount. MRR credits the first positive judgment. Recall counts positive documents recovered. The bootstrap resamples paired query differences with replacement.

The engine scores documents in memory. Limits are 1,500 documents, 100 queries, 500,000 text characters and 5 MiB per browser import. Search is lexical. Semantic embeddings and distributed indexing are outside the scope.

`npm test` covers the metrics, Unicode, misspellings, fusion endpoints, optimized sweep and CLI. `npm run build` creates a portable `rankbench.html`. `npm run test:browser` checks the interactive controls in Chrome. Override `CHROME_BIN` as needed.

The evaluation design takes inspiration from [BEIR](https://github.com/beir-cellar/beir). The bundled examples and implementations are independent. Scores here apply only to the included corpus.
