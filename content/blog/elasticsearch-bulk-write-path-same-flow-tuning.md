---
slug: "elasticsearch-bulk-write-path-same-flow-tuning"
title: "Tune an Elasticsearch Bulk Write Path, Keep the Same Flow"
excerpt: "Same bulk flow, same indices: a tuned request shape halved latency but left throughput flat. Replacing replace-scripts with versioned index added 44%."
date: "2026-12-06"
tags: ["Elasticsearch", "Bulk API", "Performance", "Client Patterns"]
author: "Ade A."
imageUrl: "/blog/elasticsearch-bulk-write-path-same-flow-tuning/hero.webp"
imageAlt: "Tangled amber strands narrowing into a clean teal line that flows left to right into a cluster of small teal cubes"
---

A bulk write path can keep its flow (validate, build ops, group, post, shard writes) and still change cost in two ways. Tuning the request shape (one index per request, 500 ops, two writers) halved per-op latency and cut p99 from 254 ms to 54 ms on a local node, with throughput unchanged. How it behaves elsewhere depends on client-to-cluster latency, which I measured in two setups. Replacing replace-if-newer scripts with `index` ops that carry an external version raised throughput 44% on existing documents. Only the second reduces the work Elasticsearch does.

**The `_bulk` API** carries many NDJSON actions in one HTTP request ([Bulk API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-bulk)). The lab behind this post models a service that writes about a dozen entity types to many indices through one bulk builder, then repeats the same test in Go, Python, Node and Java.

> **Key Takeaways**
> - Tuned shape with scripts kept: per-op p50 fell to 0.40-0.54× of baseline in all four languages, and Go p99 fell from 254 ms to 54 ms. Go throughput stayed flat (46,182 vs 49,364 docs/s, median of 10 runs).
> - Replace-if-newer scripts converted to `index` with external versioning: Go throughput rose to 70,918 docs/s on existing documents (1.44×). On hot keys it rose 1.29-1.53× in all four languages ([Index API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-index)).
> - Updating existing documents through scripts ran at 49,364 docs/s in Go. Creating new documents ran at 83,708. A test that only creates documents hides that cost.
> - `external_gte` is "meant for special use cases" and can lose data if misused, per the Index API docs. Plain `external` rejects equal versions and may suit you better.
> - With the client on a laptop and the cluster hosted (four languages, three runs), versioned `index` raised throughput 1.06× to 1.44× at the baseline shape, while the tuned shape fell to about a fifth to a third of baseline throughput. Request shape depends on latency; the versioned-op gain held.
- Judge bulk changes by per-op latency and docs per second. Request p50 shrinks whenever requests shrink ([Bulk API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-bulk)).

---

## What Does the Write Path Look Like?

The path has five steps. Each family of entities is validated, turned into ops (a scripted `update` with an `upsert` body, or a plain `index`), grouped into requests, posted as NDJSON, then applied by the shards. The baseline groups everything into one 2000-op request across all indices. The tuned version changes only step 3.

<figure class="bxf" aria-label="Animated flow of the bulk write path. A packet moves through validate, build ops, group into requests, post bulk, and shards. Below, the before panel shows one request of 2000 mixed ops. The after panel shows fourteen smaller per-index requests."><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Bulk write path: the same five steps before and after tuning. Only the grouping step changes." viewBox="0 0 760 330" width="100%" style="max-width:760px;height:auto" font-family="system-ui, sans-serif"><title>Same flow, different grouping</title><style>.a-b{fill:#334155;stroke:#475569;stroke-width:2}.a-t{fill:#e2e8f0;font-size:12px;font-weight:700}.a-s{fill:#94a3b8;font-size:10px}.a-box{animation:a-pulse 9s infinite}.a-b1{animation-delay:0s}.a-b2{animation-delay:1.1s}.a-b3{animation-delay:2.2s}.a-b4{animation-delay:3.3s}.a-b5{animation-delay:4.4s}@keyframes a-pulse{0%,3%{opacity:.45}8%,16%{opacity:1}24%,100%{opacity:.45}}.a-dot{animation:a-run 9s linear infinite}@keyframes a-run{0%{transform:translateX(0);opacity:0}4%{opacity:1}52%{transform:translateX(610px);opacity:1}56%,100%{transform:translateX(610px);opacity:0}}.a-before{animation:a-bf 9s infinite}.a-after{animation:a-af 9s infinite}@keyframes a-bf{0%,8%{opacity:.15}14%,48%{opacity:1}56%,100%{opacity:.15}}@keyframes a-af{0%,56%{opacity:.15}62%,96%{opacity:1}100%{opacity:.15}}.a-chg{animation:a-glow 9s infinite}@keyframes a-glow{0%,40%{stroke:#475569}50%,70%{stroke:#f59e0b}80%,100%{stroke:#475569}}@media (prefers-reduced-motion:reduce){.a-box,.a-before,.a-after{animation:none;opacity:1}.a-dot{animation:none;opacity:0}.a-chg{animation:none;stroke:#f59e0b}}</style><rect width="760" height="330" rx="8" fill="#1e293b"/><text x="20" y="28" font-size="15" font-weight="700" fill="#e2e8f0">Five steps. Only step 3 changes.</text><text x="20" y="48" font-size="12" fill="#94a3b8">Ops are still validated, built with the same scripts, and sent to the same fourteen indices.</text><line x1="80" y1="105" x2="680" y2="105" stroke="#475569" stroke-width="2" stroke-dasharray="4 4"/><g class="a-box a-b1"><rect class="a-b" x="20" y="78" width="120" height="54" rx="8"/><text class="a-t" x="80" y="102" text-anchor="middle">1 Validate</text><text class="a-s" x="80" y="118" text-anchor="middle">per family</text></g><g class="a-box a-b2"><rect class="a-b" x="165" y="78" width="120" height="54" rx="8"/><text class="a-t" x="225" y="102" text-anchor="middle">2 Build ops</text><text class="a-s" x="225" y="118" text-anchor="middle">script + upsert</text></g><g class="a-box a-b3"><rect class="a-b a-chg" x="310" y="78" width="120" height="54" rx="8"/><text class="a-t" x="370" y="102" text-anchor="middle">3 Group</text><text class="a-s" x="370" y="118" text-anchor="middle">into requests</text></g><g class="a-box a-b4"><rect class="a-b" x="455" y="78" width="120" height="54" rx="8"/><text class="a-t" x="515" y="102" text-anchor="middle">4 POST bulk</text><text class="a-s" x="515" y="118" text-anchor="middle">NDJSON</text></g><g class="a-box a-b5"><rect class="a-b" x="600" y="78" width="140" height="54" rx="8"/><text class="a-t" x="670" y="102" text-anchor="middle">5 Shards</text><text class="a-s" x="670" y="118" text-anchor="middle">14 indices</text></g><circle class="a-dot" cx="50" cy="150" r="6" fill="#f97316"/><g class="a-before"><rect x="20" y="170" width="720" height="62" rx="8" fill="#0f172a" stroke="#f97316" stroke-width="2"/><text x="36" y="194" font-size="12" font-weight="700" fill="#f97316">Before</text><rect x="110" y="182" width="610" height="14" rx="4" fill="#f97316"/><text x="110" y="220" font-size="11" fill="#cbd5e1">1 request, 2000 ops, all 14 indices mixed, 4 writers</text></g><g class="a-after"><rect x="20" y="246" width="720" height="62" rx="8" fill="#0f172a" stroke="#22c55e" stroke-width="2"/><text x="36" y="270" font-size="12" font-weight="700" fill="#22c55e">After</text><rect x="110" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="154" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="198" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="242" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="286" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="330" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="374" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="418" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="462" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="506" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="550" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="594" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="638" y="258" width="38" height="14" rx="3" fill="#22c55e"/><rect x="682" y="258" width="38" height="14" rx="3" fill="#22c55e"/><text x="110" y="296" font-size="11" fill="#cbd5e1">One request per index, at most 500 ops each, 2 writers. Scripts unchanged.</text></g></svg></figure>

The ops mix three kinds. Scripted `update` ops with `retry_on_conflict` are the majority. A smaller share are plain `index` ops. Some indices are daily or time-bucketed, so one request can touch many of them. That mix is what the lab reproduces: 14 synthetic indices, about 70% scripted ops, 20% plain `index`, 10% `index` with external versioning.

## What Changes in the Code?

Two edits, both small. The first keeps every op and script as written and changes how ops are grouped and sent. The second replaces one kind of script with a versioned `index`.

<figure class="bxc" aria-label="Animated code comparison. The before panel builds one scripted bulk across all indices. The after panel keeps the same scripts but builds one request per index in chunks of 500 and retries on 429."><style>.bxc{margin:1.5rem 0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;line-height:1.6}.bxc .st{display:grid}.bxc .p{grid-area:1/1;background:#0f172a;color:#cbd5e1;border-radius:8px;padding:14px 16px;border-left:4px solid;white-space:pre;overflow-x:auto}.bxc .pb{border-color:#f97316;animation:bx-b 10s infinite}.bxc .pa{border-color:#22c55e;animation:bx-a 10s infinite}.bxc .h{display:inline-block;width:100%;background:rgba(245,158,11,.18);box-shadow:inset 3px 0 0 #f59e0b}.bxc .g{display:inline-block;width:100%;background:rgba(34,197,94,.18);box-shadow:inset 3px 0 0 #22c55e;animation:bx-g 10s infinite}.bxc .c{color:#64748b}.bxc .k{color:#7dd3fc}.bxc .l{display:block;font:600 11px system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;margin-bottom:8px;color:#94a3b8}@keyframes bx-b{0%,42%{opacity:1}50%,92%{opacity:0}100%{opacity:1}}@keyframes bx-a{0%,42%{opacity:0}50%,92%{opacity:1}100%{opacity:0}}@keyframes bx-g{0%,50%{background:rgba(34,197,94,0)}60%,85%{background:rgba(34,197,94,.3)}100%{background:rgba(34,197,94,0)}}@media (prefers-reduced-motion:reduce){.bxc .st{display:block}.bxc .p{animation:none;opacity:1;margin-bottom:10px}.bxc .g{animation:none}}</style><div class="st"><div class="p pb"><span class="l">Before: one builder, every family, one request</span><span class="c">// 2000 ops per request, 14 indices mixed, 4 writers</span>
bulk := cli.Bulk()
for _, o := range ops {
    bulk.UpdateOp(types.UpdateOperation{
        Index_: &amp;o.Index, Id_: &amp;o.ID,
        RetryOnConflict: some.Int(10),
    }, nil, &amp;types.UpdateAction{Script: &amp;o.Script, Upsert: o.Doc})
}
<span class="h">res, err := bulk.Do(ctx)            // one request, mixed indices</span></div><div class="p pa"><span class="l">After: same ops, same scripts, tuned shape</span><span class="c">// at most 500 ops per request, one index per request, 2 writers</span>
<span class="g">for _, idx := range indices {                // split by index</span>
<span class="g">    for _, chunk := range chunks(opsFor(idx), 500) {</span>
        bulk := cli.Bulk()
        for _, o := range chunk {
            bulk.UpdateOp(<span class="k">/* identical to before */</span>)
        }
<span class="g">        res, err := doWithBackoff(ctx, bulk)     // retry 429 and 5xx</span>
    }
}</div></div></figure>

The first edit adds a loop and a chunk size. The ops are identical. The second edit swaps the op itself. A scripted `update` makes the primary shard load the existing document, run the script, and index the result ([Update API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-update)). A versioned `index` skips the load and the script.

**A replace-if-newer script** is an update script that overwrites the stored document unless the stored timestamp is newer than the incoming one. **External versioning** lets the caller supply the document version instead of letting Elasticsearch count it ([Index API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-index)). Here is the replace-if-newer op as the lab sends it:

```json
{"update":{"_index":"labv2-orders","_id":"orders-42","retry_on_conflict":10}}
{"script":{"source":"if (ctx._source.ts != null && ctx._source.ts > params.ts) { ctx.op = 'noop'; } else { ctx._source = params.new_doc; }","lang":"painless","params":{"ts":2042,"new_doc":{"id":"orders-42","ts":2042,"status":"paid","amount":42.25}}},"upsert":{"id":"orders-42","ts":2042,"status":"paid","amount":42.25}}
```

The same rule as a versioned `index`:

```json
{"index":{"_index":"labv2-orders","_id":"orders-42","version":2042,"version_type":"external_gte"}}
{"id":"orders-42","ts":2042,"status":"paid","amount":42.25}
```

The two ops differ on stale writes. The script skips one silently with a `noop`. The versioned op rejects it with a 409. A strictly newer version wins in both. An equal `ts` replaces the document in the script and under `external_gte`, and is rejected under plain `external` ([Index API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-index)).

### What Is a Versioned Index Op?

It is an ordinary `index` op with two extra parameters, `version` and `version_type`. It is not a different kind of index, and it needs no mapping change. Every document has a version number. By default Elasticsearch counts it, starting at 1 and incrementing on each update. With external versioning the client supplies the number, for example a timestamp or a sequence from its source database. The value must be a non-negative long.

Elasticsearch then compares the supplied number with the stored one, with no script and no read of the old source on your side:

| `version_type` | Written when the supplied version is | Otherwise |
|---|---|---|
| `external` | strictly higher than the stored version, or the document is new | 409 version conflict |
| `external_gte` | equal to or higher than the stored version, or the document is new | 409 version conflict |

The Index API docs say that with this scheme only the latest version wins if operations arrive out of order. They also say `external_gte` is meant for special use cases and, if used incorrectly, can result in loss of data ([Index API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-index)).

This only matches a script when the client already holds the full new document and a number that always grows with each change. If either is missing, keep the script. The lab compares like with like: each scripted replace becomes a versioned `index`, and nothing else in the flow moves.

> **Assumption:** I did not have the production scripts. I inferred two shapes from the way the ops are used: a replace-if-newer script keyed on a timestamp, and a merge script that adds bucket amounts by bucket id. Real scripts with other logic may not convert. Bucket-merge ops stay scripts in every variant here, because a versioned `index` cannot express a merge.

## How Was It Tested?

The lab is a single-node Elasticsearch 9.1.5 in Docker with 1.5 CPUs and a 1 GB heap, one shard per index. A search for `status:paid` runs every 200 ms during writes. Each run sends 100,000 ops. Three scenarios cover different states:

| Scenario | State before the run |
|---|---|
| New | Empty indices, every ID unique |
| Existing | All 100,000 documents pre-seeded, every op overwrites one |
| Hot keys | 1,000 documents, each written about 100 times by concurrent writers |

<!-- [PERSONAL EXPERIENCE] -->

I ran the first version of this lab against the New scenario only, with a trivial script. It showed a 792 ms to 14 ms drop and I almost published it. The drop came from comparing 2000-op requests with 500-op requests under different writer counts. The New scenario also never touched an existing document, so scripts never loaded one and `retry_on_conflict` never fired. The grid below varies one setting at a time and adds the two scenarios that exercise the real cost.

The grid has four factors (grouping, ops per request, writers, replace-by-script or by versioned index), 16 cells per scenario, and 3 repetitions in shuffled order. For the existing-document scenario I ran 10 repetitions of the three shapes discussed here, because throughput on that path showed a slow mode in about 1 run in 5 regardless of shape. Python, Node and Java then ran the same three shapes against the same node, in the same session as a Go run. Their NDJSON matches Go byte for byte once timestamps are masked.

## What Did the Numbers Show?

<!-- [ORIGINAL DATA] -->

Each shape ran against the same node, in shuffled order.

<figure class="bxr" aria-label="Updating existing documents, Go, medians of 10 runs. Throughput: baseline 49,364 docs per second, tuned shape 46,182, tuned shape with versioned index 70,918. Per-op p50 latency: 0.066, 0.034 and 0.018 milliseconds."><style>.bxr{margin:1.5rem 0;background:#1e293b;color:#e2e8f0;border-radius:8px;padding:18px 20px;font-family:system-ui,sans-serif;font-size:12.5px}.bxr .h{margin:0 0 2px;font-size:15px;font-weight:700;color:#e2e8f0}.bxr .s{color:#94a3b8;margin:0 0 14px}.bxr .g{margin:14px 0 6px;font-weight:700;color:#cbd5e1}.bxr .r{display:grid;grid-template-columns:150px 1fr;gap:10px;align-items:center;margin:6px 0}.bxr .t{color:#94a3b8}.bxr .b{display:block;height:22px;border-radius:5px;animation:bx-grow 9s ease-out infinite}.bxr .b i{font-style:normal;font-weight:700;color:#0f172a;padding-left:8px;line-height:22px;font-size:12px;white-space:nowrap}.bxr .o{background:#f97316}.bxr .a{background:#38bdf8}.bxr .v{background:#22c55e}.bxr .d2{animation-delay:.25s}.bxr .d3{animation-delay:.5s}@keyframes bx-grow{0%{clip-path:inset(0 100% 0 0)}14%,92%{clip-path:inset(0 0 0 0)}100%{clip-path:inset(0 100% 0 0)}}@media (prefers-reduced-motion:reduce){.bxr .b{animation:none;clip-path:none}}</style><div class="h">Updating existing documents: same flow, three shapes</div><p class="s">Go, 100,000 ops against pre-seeded documents, median of 10 runs. Bar length is relative within each group.</p><div class="g">Throughput, docs per second (higher is better)</div><div class="r"><span class="t">Baseline</span><span class="b o" style="width:69.6%"><i>49,364</i></span></div><div class="r"><span class="t">Tuned shape</span><span class="b a d2" style="width:65.1%"><i>46,182</i></span></div><div class="r"><span class="t">Tuned + versioned index</span><span class="b v d3" style="width:100%"><i>70,918</i></span></div><div class="g">Per-op p50 latency, milliseconds (lower is better)</div><div class="r"><span class="t">Baseline</span><span class="b o" style="width:100%"><i>0.066</i></span></div><div class="r"><span class="t">Tuned shape</span><span class="b a d2" style="width:51.5%"><i>0.034</i></span></div><div class="r"><span class="t">Tuned + versioned index</span><span class="b v d3" style="width:27.3%"><i>0.018</i></span></div></figure>

| Existing documents, Go, median of 10 | p50 | p99 | Per-op p50 | Docs/s |
|---|---:|---:|---:|---:|
| Baseline: mixed, 2000 ops, 4 writers, scripts | 133 ms | 254 ms | 0.066 ms | 49,364 |
| Tuned: split by index, 500 ops, 2 writers, scripts | 17 ms | 54 ms | 0.034 ms | 46,182 |
| Tuned plus versioned index for replace ops | 9 ms | 32 ms | 0.018 ms | 70,918 |

<!-- [UNIQUE INSIGHT] -->

Tuning lowered the tail and the per-op cost, and throughput did not rise. The slow mode appeared in 2 of 10 baseline runs (19,532 and 22,536 docs/s) and 2 of 10 versioned runs (about 26,000-28,000). The tuned shape ranged from 35,458 to 49,784. Treat a 6% difference in the median as noise.

### Did the other languages agree?

Mostly. Latency and hot-key results agree in all four. The existing-document column does not. Three runs per cell, same node, same session.

| Language | Tuned per-op p50 | Versioned per-op p50 | Versioned docs/s, hot keys | Versioned docs/s, existing |
|---|---:|---:|---:|---:|
| Go | 0.53× | 0.28× | 1.29× | 0.60× |
| Python | 0.54× | 0.26× | 1.37× | 1.49× |
| Node | 0.40× | 0.20× | 1.53× | 1.98× |
| Java | 0.53× | 0.26× | 1.44× | 1.02× |

All ratios are relative to each language's own baseline. The existing-document throughput column swings from 0.60× to 1.98× across languages. That is the slow mode again, at three runs each. I read it as unresolved, and the 10-run Go result as the better estimate.

### What happened under conflicts?

Hot keys exercise `retry_on_conflict`. In Go, the baseline lost 400 of 100,000 ops to exhausted retries (a 409 after 10 attempts) and skipped 2,200 stale writes as no-ops. The tuned shape lost 1,343 and skipped 6,384, because more concurrent requests now reach the same index. The versioned variant had no exhausted retries. It refused about 15,900 stale writes with a 409, which is the intended outcome of external versioning: an older version loses.

### Does the result change with client-to-cluster latency?

Yes. The shape result flips when the client is far from the cluster, and the versioned-op result does not. The local runs above use a client on the same machine as the node. I repeated the grid in all four languages with the client on a laptop and the cluster on a hosted 4-node deployment running Elasticsearch 9.5.7, reached over the public internet. Both setups are single points on a latency range, not a ranking of environments. Three runs per cell, median docs per second.

| Remote client | Baseline docs/s | Baseline shape, versioned | Tuned shape, scripts | Tuned shape, versioned |
|---|---:|---:|---:|---:|
| Go, existing documents | 23,811 | 1.42× | 0.29× | 0.37× |
| Go, hot keys | 22,620 | 1.44× | 0.35× | 0.41× |
| Python, existing documents | 37,157 | 1.23× | 0.18× | 0.23× |
| Python, hot keys | 37,787 | 1.26× | 0.20× | 0.23× |
| Node, existing documents | 39,201 | 1.17× | 0.19× | 0.23× |
| Node, hot keys | 40,256 | 1.16× | 0.20× | 0.24× |
| Java, existing documents | 40,566 | 1.21× | 0.18× | 0.22× |
| Java, hot keys | 39,274 | 1.06× | 0.20× | 0.24× |

Ratios are against each row's own baseline. Replacing scripts with versioned ops raised throughput in every row at the baseline shape, by 1.06× to 1.44×. At the tuned shape it raised throughput 1.18× to 1.27× over the tuned scripts. The gain is smaller than the local 1.44× and the hot-key rows are close to noise for Java, so I would not quote one number for it.

The tuned shape (two writers, 500-op requests) ran at roughly a fifth to a third of baseline speed in all four languages. Each request waits one network round trip, and two writers cannot hide it. Four writers sending 2000-op requests can. There were no 429s and no write rejections, so the cluster was not the limit. Go's baseline ran slower than the other three here. I did not investigate why, so compare ratios within a language, not docs per second across languages. A client in the same region would sit between the two setups, and I did not measure that.

## What Should You Change First?

1. **Measure per-op latency and docs per second.** Request p50 improves whenever requests shrink, regardless of how much work each document costs.
2. **Test against existing documents and hot keys.** Creating new documents is 70% faster than overwriting through scripts in this lab, and conflicts never appear without shared IDs.
3. **Convert replace-if-newer scripts first.** If the application holds the full document and a monotonic version, a versioned `index` does the same job. Pick `external` or `external_gte` on purpose.
4. **Leave merge scripts alone.** A bucket merge needs the stored document. Tune its request shape instead.
5. **Test request shape from where your client runs.** Smaller, per-index requests cut p99 on a local node and lost no throughput, but they increased exhausted conflicts on hot keys. Over the internet to a hosted cluster they cut throughput to between a fifth and a third, because two writers could not cover the round trips.

Related write-path context lives in [Getting data into Elasticsearch](/blog/getting-data-into-elasticsearch). To see what a busy cluster reports, read [Elasticsearch stack monitoring](/blog/elasticsearch-stack-monitoring) and [shards, segments and fragmentation](/blog/elasticsearch-shards-segments-fragmentation).

## What Does This Test Not Prove?

- **Inferred scripts.** The scripts are my reconstruction, stated above. The conversion applies only if your scripts reduce to replace-if-newer.
- **One local node for most numbers.** 1.5 CPUs, one shard per index, no replicas. The hosted run shows multi-node and network effects change the ratios.
- **Quiet conditions.** No HTTP 429 and no write rejections in any run. This lab never reached the saturation regime.
- **Small samples.** Three runs per cell in the grid and in the cross-language table. The existing-document path has a slow mode I could not explain.
- **Raw HTTP clients.** I used NDJSON over plain HTTP in every language. Official bulk helpers add batching and retry logic of their own.
- **Two latency points.** The remote run uses three runs per cell, one client location, and Elasticsearch 9.5.7 against 9.1.5 locally. A same-region client was not tested.

> **Citation capsule:** On single-node Elasticsearch 9.1.5 (1.5 CPUs, 1 GB heap) with a 14-index mix of 70% scripted updates and 30% plain or versioned index ops, tuning the bulk request shape (split by index, 500 ops, 2 writers) halved per-op latency in Go, Python, Node and Java and cut Go p99 from 254 ms to 54 ms, while Go throughput on existing documents stayed flat (46,182 vs 49,364 docs/s, median of 10 runs). Converting inferred replace-if-newer scripts to `index` with `external_gte` versioning raised Go throughput to 70,918 docs/s (1.44×) and raised hot-key throughput 1.29-1.53× in all four languages. The Index API docs describe `external_gte` as meant for special use cases. Sources: lab measurements 2026-12-06; [Bulk API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-bulk); [Update API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-update); [Index API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-index).

---

## FAQ

### Does tuning the request shape help throughput?
Not in this test. Per-op latency halved and p99 fell sharply, but Go throughput on existing documents stayed within noise (46,182 vs 49,364 docs/s). Use it to protect latency when ingest shares a cluster with search.

### Do the results change with network latency?
The versioned-op gain stayed. The request-shape result flipped. With a remote client (four languages, three runs), versioned `index` beat the scripts in every row at the baseline shape, by 1.06× to 1.44×. The tuned shape ran at about a fifth to a third of baseline throughput, because two writers could not hide the network round trips.

### Can I replace every scripted upsert with an index op?
No. Replace-if-newer logic converts to a versioned `index`. Merge, conditional-delete and partial-update scripts need the stored document and stay scripts.

### Is external_gte safe to use?
Only with care. The Index API docs say `external_gte` is meant for special use cases and can lose data if misused. Plain `external` rejects a write whose version equals the stored one, which is safer when equal versions should not overwrite.

### Why compare per-op latency instead of request p50?
Request p50 falls whenever requests get smaller. A 500-op request finishes faster than a 2000-op request even if each document costs the same. Divide by ops per request, or compare docs per second.
