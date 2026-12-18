---
slug: "elasticsearch-whats-new-9-6"
title: "Elasticsearch 9.6: FIELD_EXTRACT and Exemplars"
excerpt: "Elasticsearch 9.6 makes FIELD_EXTRACT GA and turns metric exemplars on by default. AlertZero is a preview, and four known issues need a read."
date: "2026-12-08"
tags: ["Elasticsearch", "ES|QL", "Observability", "Security", "Kubernetes"]
author: "Ade A."
imageUrl: "/blog/elasticsearch-whats-new-9-6/hero.webp"
imageAlt: "Elastic logo with eight icons: ES|QL, vectors, exemplars, nightshift (Serverless), AlertZero, alerting, Agent Builder, ECK"
---

Elasticsearch 9.6 is mostly an ES|QL release. `FIELD_EXTRACT`, `HIGHLIGHT` and `LIMIT BY` are generally available. Metric exemplars ingestion and ES|QL Data Federation (technical preview) are on by default. New `bbq_disk` indices auto-calibrate by default. Two AI previews sit alongside: AlertZero in Elastic Security and nightshift in Observability Serverless. The Elasticsearch known issues page lists four entries for 9.6.0, so read it before you upgrade.

> **Key Takeaways**
> - `FIELD_EXTRACT` is GA in 9.6, and so are `LIMIT BY` and `HIGHLIGHT`. `DEDUP`, `DENSE_VECTOR` and KNN on runtime fields are technical preview ([flattened fields](https://www.elastic.co/docs/reference/query-languages/esql/esql-flattened-fields), [LIMIT](https://www.elastic.co/docs/reference/query-languages/esql/commands/limit), [HIGHLIGHT](https://www.elastic.co/docs/reference/query-languages/esql/commands/highlight), [DEDUP](https://www.elastic.co/docs/reference/query-languages/esql/commands/dedup), [DENSE_VECTOR](https://www.elastic.co/docs/reference/query-languages/esql/commands/dense-vector), [runtime search](https://www.elastic.co/docs/reference/query-languages/esql/esql-runtime-search)).
> - ES|QL Data Federation is "enabled by default in technical preview" and can be switched off with `esql.federation.enabled: false` ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch), [Data Federation](https://www.elastic.co/docs/reference/query-languages/esql/esql-data-federation)). The release note says it "requires an Enterprise or trial license".
> - Metric exemplars ingestion is on by default. The dynamic cluster setting `xpack.metrics.exemplars.enabled` turns it off ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).
> - `bbq_disk` auto-calibration is the default for fields in indices created in 9.6 or later ([BBQ mapping reference](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/bbq)).
> - AlertZero is a technical preview, off by default, with Manual autonomy for every Worker. nightshift is a Tech Preview on Observability Serverless only ([AlertZero](https://www.elastic.co/docs/solutions/security/alertzero), [nightshift](https://www.elastic.co/docs/solutions/observability/nightshift/nightshift)).
> - ECK 3.6.0 adds Elasticsearch PKI authentication, which needs Elasticsearch 9.6.0 or later and an Enterprise license ([ECK release notes](https://www.elastic.co/docs/release-notes/cloud-on-k8s)).

<picture>
<source media="(max-width: 600px)" srcset="/blog/elasticsearch-whats-new-9-6/release-map-mobile.svg">
<img src="/blog/elasticsearch-whats-new-9-6/release-map.svg" alt="Elasticsearch 9.6 features grouped by area, labelled generally available or technical preview" style="width:100%;height:auto">
</picture>

This post is based on the 9.6.0 release notes and the feature pages they link to. The pages carry no release date, so I give none. Where docs and release notes disagree, I say so. For the previous release, see [What's New in Elasticsearch 9.5](/blog/elasticsearch-whats-new-9-5). For vectors, see [BBQ and DiskBBQ](/blog/elasticsearch-bbq-diskbbq-vector-search).

## GA vs Technical Preview at a Glance

The table lists the main items with a stated status. Smaller previews, such as the Kubernetes and Sublime Security connectors, the Cases attachments APIs, `double_range` support, `unmapped_fields="LOAD_ALL"` and the experimental kNN recall evaluation endpoint, are covered in the sections below.

<div style="overflow-x:auto">

| Feature | Area | Status in 9.6 | Scope note |
|---|---|---|---|
| `FIELD_EXTRACT`, `LIMIT BY`, `HIGHLIGHT` | ES\|QL | GA | `FIELD_EXTRACT` was preview in 9.5 |
| `DEDUP`, `DENSE_VECTOR`, KNN on runtime `dense_vector` | ES\|QL | Technical preview | Stack 9.6 |
| `match_phrase` on runtime expressions | ES\|QL | Technical preview per release notes, GA per reference page | Docs disagree |
| Data Federation | ES\|QL | Technical preview, on by default | Enterprise subscription |
| `bbq_disk` auto-calibration default | Vector | GA | New 9.6 indices only |
| nightshift | Observability | Tech Preview | Observability Serverless, Complete tier |
| AlertZero | Security | Technical preview | Stack 9.6 and Serverless |
| Security workflow triggers | Security | Technical preview | Security release notes |
| Universal Alerting | Platform | GA, on by default | Kibana 9.6.0 |
| Agent Builder connectors | Platform | Technical preview | Kibana 9.6.0 |
| Elastic CLI | Platform | Technical preview | Not stated as new in 9.6 |

</div>

## Search and ES|QL: What Changed?

### FIELD_EXTRACT Reads Flattened Sub-Fields (GA)

`FIELD_EXTRACT` is GA in 9.6. It was a preview in 9.5. The release notes say ES|QL "can now read flattened fields and pull out their sub-fields with the FIELD_EXTRACT function" ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)). It returns a keyword, so cast the result when you need a number.

The [ES|QL flattened fields page](https://www.elastic.co/docs/reference/query-languages/esql/esql-flattened-fields) has this example:

```esql
FROM flattened_otel_logs
| WHERE @timestamp == "2020-01-01T00:02:48.461Z"
| EVAL host.name = field_extract(resource.attributes, "host.name")
| KEEP @timestamp, host.name
```

The [function reference](https://www.elastic.co/docs/reference/query-languages/esql/functions-operators/string-functions/field_extract) lists the edge cases. The dot is a literal key character, so JSONPath syntax does not work, and neither does bracket or index access. Keys are case-sensitive, and a missing key returns null. Only the root flattened field is readable directly, and the page says sub-field access "will change in a future release."

KQL and QSTR reject `FIELD_EXTRACT` values, while `MATCH` and the `:` operator accept them. KNN on `FIELD_EXTRACT` values is a preview since 9.6.

### LIMIT BY and HIGHLIGHT Are GA

`LIMIT BY` keeps up to n rows per group. The [LIMIT reference](https://www.elastic.co/docs/reference/query-languages/esql/commands/limit) says it was preview in 9.4 and 9.5 and is GA in 9.6. Nulls compare equal, and multivalues compare as a whole.

```esql
FROM employees
| SORT salary DESC
| LIMIT 1 BY gender
| KEEP first_name, last_name, salary, gender
```

The default result size is 1,000 rows with a cap of 10,000.

`HIGHLIGHT` brings "the highlighting features of the Elasticsearch _search API to ES|QL" ([HIGHLIGHT reference](https://www.elastic.co/docs/reference/query-languages/esql/commands/highlight)). It reuses the full-text query from a preceding `WHERE` and writes `highlight_<field>` columns. Defaults are `<em>` tags and five fragments of 100 characters. `semantic_text` fields match lexically only.

### DEDUP, DENSE_VECTOR and Runtime Search (Technical Preview)

`DEDUP` is a technical preview. It takes no arguments and removes duplicate rows across all columns ([DEDUP reference](https://www.elastic.co/docs/reference/query-languages/esql/commands/dedup)). Unsupported column types raise a validation error.

```esql
FROM employees
| WHERE emp_no IN (10001, 10002, 10003, 10005, 10006)
| KEEP gender
| DEDUP
| SORT gender
```

The `DENSE_VECTOR` command "generates vector embeddings from one or more text or keyword columns" ([DENSE_VECTOR reference](https://www.elastic.co/docs/reference/query-languages/esql/commands/dense-vector)). The `inference_id` option picks the endpoint. Without it, the default order is `.jina-embeddings-v5-text-small` on the Elastic Inference Service, then `.multilingual-e5-small-elasticsearch`.

```esql
FROM books
| WHERE book_no IN ("7480", "8605")
| DENSE_VECTOR title WITH { "inference_id" : "test_dense_inference" }
| SORT book_no
| KEEP book_no, title, title_dense_vector
```

The command is limited to 1,000 rows by default. Image input needs an explicit multimodal `inference_id`. A multivalue column embeds only its first value.

KNN on runtime `dense_vector` expressions is also a preview. On such an expression, KNN "runs an exact search instead" and needs a `LIMIT` after it ([runtime search page](https://www.elastic.co/docs/reference/query-languages/esql/esql-runtime-search)):

```esql
FROM cooking_blog METADATA _score
| DENSE_VECTOR description_embedding = description WITH {"inference_id": "my_embedding_model"}
| WHERE KNN(description_embedding, TEXT_EMBEDDING("vegan recipe", "my_embedding_model"))
| SORT _score DESC
| LIMIT 10
```

Full-text search on runtime expressions is where the sources disagree. The release notes say "This functionality is in technical preview and may be changed or removed in a future release." The runtime search page labels it Generally available since 9.6 on Elastic Stack, with Preview in 9.5. Treat it as preview until Elastic reconciles the two.

The `unmapped_fields` setting gains a `LOAD_ALL` value, a preview, which returns all unmapped fields in one `_unmapped_fields` column ([unmapped fields page](https://www.elastic.co/docs/reference/query-languages/esql/esql-unmapped-fields)). The release notes also list `double_range` field support in technical preview.

### ES|QL Data Federation: On by Default, Still a Preview

The release note reads: "ES|QL Data Federation is now enabled by default in technical preview." In 9.5 it was Experimental. The [Data Federation page](https://www.elastic.co/docs/reference/query-languages/esql/esql-data-federation) lists the limits:

- The release note says it "requires an Enterprise or trial license". The page says it requires an Enterprise subscription on Elastic Cloud Hosted, Elastic Cloud Enterprise, Elastic Cloud on Kubernetes and self-managed clusters. It is not available on Windows for self-managed deployments.
- The data source type is `s3` only. Formats are Parquet, NDJSON, CSV and TSV.
- `LOOKUP JOIN` with a dataset as lookup target and `TS` fail with a clear error.

<!-- [UNIQUE INSIGHT] -->
A preview that is also on by default reaches operators who never chose it. The off switch is a static setting that restarts every node.

Once you configure a dataset as the page describes, querying it is short:

```esql
FROM my_s3_bucket_logs | LIMIT 10
```

To turn it off, set `esql.federation.enabled: false` in `elasticsearch.yml` on every node. It is a static setting, so each node restarts. The Kibana UI has its own switch, `dataFederation:enabled`.

### roaring_bitmap Aggregation

The release notes add a [roaring_bitmap aggregation](https://www.elastic.co/docs/reference/aggregations/search-aggregations-metrics-roaring-bitmap-aggregation) that "returns the exact distinct values of an integer or long field across all matching documents." The page gives no status label. The release notes list no new batched query phase or synonym feature in 9.6, only fixes.

---

## Vector Search and Inference

### bbq_disk Auto-Calibration Is the Default for New Indices

The [BBQ mapping reference](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/bbq) says: "Auto-calibration is enabled by default, using the iso_sizing profile, for bbq_disk fields in indices created in 9.6 or later." Indices created in 9.5 keep the earlier default. Calibration targets 90% recall at k=10. It runs on merges of at least 10,000 vectors and samples up to 17,000.

`auto_calibrate` accepts `true`, `false`, `"iso_sizing"`, `"quality"` and `"disabled"`. The setting is updatable on an existing field. The BBQ page shows a new index that picks the `quality` profile:

```json
PUT my-quality-calibrated-index
{
  "mappings": {
    "properties": {
      "my_vector": {
        "type": "dense_vector",
        "dims": 1024,
        "index": true,
        "index_options": {
          "type": "bbq_disk",
          "auto_calibrate": "quality"
        }
      }
    }
  }
}
```

Inspect results with `GET <index>/_stats?include_auto_calibration=true`. `bbq_disk` as the default `dense_vector` type is not new. It has been the default since 9.4 when the license allows it.

### dense_vector Query for Exact Scoring

The [dense_vector query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-dense-vector-query) "performs exact, brute-force scoring of a query vector against every document that has a value for a dense_vector field." It works on fields with `index: false`.

```json
POST my-image-index/_search
{
  "query": {
    "dense_vector": {
      "field": "image-vector",
      "query_vector": [-5, 9, -12]
    }
  }
}
```

An exact query gives a baseline for recall checks. That use is my suggestion, not the page's.

### Recall Evaluation and Other bbq_disk Items

The release notes call the kNN recall evaluation endpoint "experimental". Its [API page](https://www.elastic.co/docs/api/elasticsearch/operation/operation-knn-eval) states no status. It is `POST /{index}/_knn_eval` for non-nested `bbq_disk` fields. Two settings, `search.knn_eval.enabled` and `index.knn_eval.enabled`, gate it.

### Inference API Changes

The inference API gains a `document_extraction` task type that extracts content from documents such as PDFs or images ([API page](https://www.elastic.co/docs/api/elasticsearch/operation/operation-inference-document-extraction)). A Tencent Cloud inference service appears in the notes, but no docs page for it turned up, so no syntax is shown. For the wider platform, see [Elasticsearch AI Platform](/blog/elasticsearch-ai-platform).

---

## Observability: Exemplars, nightshift and OTel

### Metric Exemplars Are On by Default

Metric exemplars are the main ingest change. The release notes say: "Ingestion is enabled by default and can be turned off with the dynamic cluster setting xpack.metrics.exemplars.enabled." Exemplars from OTLP and Prometheus remote write land in `exemplars-*` data streams ([Prometheus remote write API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-prometheus-remote-write)). API keys used for ingestion need `create_doc` and `auto_configure` on those streams.

No status label appears. Set the setting to `false` after the cluster is on 9.6 if you want exemplars off. See also [Getting Data into Elasticsearch](/blog/getting-data-into-elasticsearch).

### nightshift: AI SRE on Observability Serverless (Tech Preview)

nightshift is "an AI site reliability engineer (SRE) available in Elastic Observability Serverless that helps you detect, investigate, and resolve problems in your production systems" ([nightshift overview](https://www.elastic.co/docs/solutions/observability/nightshift/nightshift)). Its [known issues page](https://www.elastic.co/docs/solutions/observability/nightshift/known-issues) says: "Elastic nightshift is in Tech Preview."

The docs say it is "available on Elastic Observability Serverless projects on the Complete tier, in the default space only." The known issues page adds: "It isn't available on Elastic Cloud Hosted or self-managed deployments."

<!-- [UNIQUE INSIGHT] -->
No 9.6.0 release note for Kibana, Observability, Security or Elastic Agent mentions nightshift. The only 9.6.0 mention is an Elasticsearch authorization entry: "Grant Nightshift source view read privileges implicitly per space." The docs say nightshift is not available on self-managed deployments, so a self-managed 9.6 cluster gains no nightshift feature from it. Plan nightshift by project type, not by Stack version.

**How it works.** A trigger starts it: a question, "Investigate" on an alert or significant event, or an automation. It investigates, with hypotheses "ranked by confidence", reads its Wiki and Memory, and proposes actions. You decide. The docs state: "Elastic nightshift doesn't change your environment unless you let it run your workflows." They also warn: "Conclusions can be wrong."

**What it needs.** An admin enables it, which needs the `manage_security` cluster privilege. You do not need an LLM connector, because it uses the Elastic Inference Service. The [get started page](https://www.elastic.co/docs/solutions/observability/nightshift/get-started) covers connectors and a read-only API key.

**Limits and costs the docs state.** Detection works best on logs, and first signals take 40 minutes to about 2.5 hours ([limitations](https://www.elastic.co/docs/solutions/observability/nightshift/known-issues)). Default run limits are 5 automatic, 5 manual and 10 total investigations per day ([settings](https://www.elastic.co/docs/solutions/observability/nightshift/settings)). An investigation stops after 60 minutes at most.

The [cost page](https://www.elastic.co/docs/solutions/observability/nightshift/cost-and-models) cites Elastic's testing: about $1.50 per investigation and "a few dollars per day" for detection, billed per token through EIS. There is no bring-your-own model.

The [reference architecture page](https://www.elastic.co/docs/solutions/observability/nightshift/reference-architecture) describes limited modes for other deployments: Elastic Cloud Hosted gets investigation but not detection, and self-managed clusters get investigation "possible, with care." The known issues page still says it is not available there.

The [nightshift CLI page](https://www.elastic.co/docs/reference/elastic-cli/cli/nightshift) marks `elastic nightshift ask` "experimental and subject to significant changes". It works only on Serverless Observability projects, needs the `agentBuilder:experimentalFeatures` advanced setting, and is hidden when the context is an Elastic Stack version.

**Who should care.** Teams on Observability Serverless Complete with log-heavy services. Everyone else can skip it.

### PromQL, TSDB and DLM

The 9.6.0 release notes add PromQL `sort`, `sort_desc` and `histogram_fraction`, and specialized tail merge settings for TSDB. Data stream lifecycle gains a frozen health indicator. The 9.5 post covered the ES95 TSDB codec and metric temporality. The 9.6.0 release notes carry nothing on either. The [columnar index mode reference](https://www.elastic.co/docs/reference/elasticsearch/columnar) labels parts of the mode rather than the mode as a whole. For example, the `text` default of `index_options: docs` and `vectordb_columnar` are "Preview since 9.6", and preserved null elements in `_source` are "Preview from 9.5 to 9.6". For storage tuning, see [Elasticsearch Stack Storage Optimization](/blog/elasticsearch-stack-storage-optimization).

### Elastic Agent as an OTel Collector

Elastic Agent 9.6.0 adds these components to the OTel Collector configuration, none with a status label: the Adaptive Tail Sampling processor, the Syslog receiver, the `sigv4auth` extension and a Prometheus remote write v1 receiver ([Elastic Agent release notes](https://www.elastic.co/docs/release-notes/elastic-agent)). It also lists: "Support OAuth2 authentication for the Kafka output."

For collectors, gateways and Streams, see [Observability with Elasticsearch and EDOT](/blog/observability-with-elasticsearch-edot).

---

## Security 9.6: AlertZero and Rule Updates

### AlertZero (Technical Preview)

The Security release notes say 9.6.0 "adds AlertZero (technical preview), an agentic layer in Elastic Security." The [AlertZero overview](https://www.elastic.co/docs/solutions/security/alertzero) calls it "the agentic layer of Elastic Security" whose Workers are AI agents that "triage alerts, hunt for threats, tune detection rules, and investigate attacks on a schedule."

**It is off by default.** Turn it on per space with the advanced setting `securitySolution:enableAlertZero`, then reload Kibana. See the [setup page](https://www.elastic.co/docs/solutions/security/alertzero/set-up-alertzero).

**Four Watches, six Workers.** Workers run as managed workflows ([Watches and Workers](https://www.elastic.co/docs/solutions/security/alertzero/watches-and-workers)).

| Watch | Workers | What they do |
|---|---|---|
| Triage | Alert Triage, Attack Discovery | Classify alerts, propose closing false positives, group alerts into attacks |
| Hunt | Continuous Threat Hunt | Hunt for threat-report activity, record detection gaps |
| Detection | Rule Tuning, Rule Coverage | Tune noisy rules, enable, install or draft rules for gaps |
| Forensics | Endpoint Analysis | Rebuild the attack timeline on a host, propose isolate or kill-process |

**Autonomy and review.** "Every Worker starts at Manual autonomy." A Worker approves its own proposed actions only at Supervised, and changes to detection rules always wait for you. Each proposed action expires 72 hours after a Worker proposes it ([Work in AlertZero](https://www.elastic.co/docs/solutions/security/alertzero/work-in-alertzero)).

**Privileges.** Approved actions run as the approver. Turning Workers on needs `manage_security`, which, the [privileges page](https://www.elastic.co/docs/solutions/security/alertzero/alertzero-privileges) warns, "lets anyone who has it manage users and roles for the whole cluster."

**Requirements and billing.** You need an AI model, either Elastic Managed LLM or an external endpoint, and alerts in Security. Endpoint Analysis needs Elastic Defend. Workers run as workflows, so each run counts as a workflow execution, and each agent response counts as an Elastic Agent Builder execution. If the space uses an Elastic Managed LLM, Elastic bills its model calls by token. Third-party model providers bill you directly.

**Where it applies.** The docs mark it "Preview since 9.6" for Elastic Stack and "Preview" for Serverless. The billing line also says "Elastic Cloud Hosted: Preview", while the privileges page lists Stack only. I could not reconcile the two, so confirm Elastic Cloud Hosted availability with Elastic.

**Who should care.** Security teams that can test in a non-production space with Manual autonomy and a scoped role. Do not grant `manage_security` broadly.

**Known issues.** The [Security known issues page](https://www.elastic.co/docs/release-notes/security/known-issues) lists three for Elastic Stack 9.6.0, all affecting AlertZero Workers or their access:

- Workflows stay off after a license drops below Enterprise and is restored.
- Custom roles get errors instead of a privileges message.
- Workers keep running after their space is deleted.

### Other Security Changes

Security workflow triggers, which start a workflow when an alert or attack changes status, tags or assignees, are a technical preview. A public Attacks API searches and updates attacks. Detection rules add MITRE ATLAS 2026.09 support, and ATT&CK mappings move to v20.1 ([Security release notes](https://www.elastic.co/docs/release-notes/security)).

---

## Platform: Agent Builder, Workflows, and Connectors

### Universal Alerting and Workflows

The Kibana release note reads: "Make Universal Alerting generally available and turn it on by default." It "relies on Workflows" ([Kibana release notes](https://www.elastic.co/docs/release-notes/kibana)). The notes do not give the old default, so test in staging if you manage alerting rules as code. See also [Elasticsearch Stack Monitoring](/blog/elasticsearch-stack-monitoring).

Workflows gain a GA read-only graph view and GA Cases workflow triggers such as `cases.caseCreated`. Human-in-the-loop requests can go out through HTTP, Slack and email, as well as Microsoft Teams and ServiceNow comments.

### Agent Builder Connectors

The release note says: "Make connectors in Agent Builder available as a technical preview." You no longer need `agentBuilder:experimentalFeatures` for them. The connectors docs page still says the library "is hidden until you turn on" that setting and looks stale. I follow the release note.

Kibana also adds a Kubernetes connector and a Sublime Security connector as technical previews, plus more connectors such as Datadog. Public Cases attachments APIs are a technical preview.

### Elastic CLI (Technical Preview)

The Elastic CLI is "a single command-line interface for Elasticsearch, Kibana, and Elastic Cloud" ([Elastic CLI](https://www.elastic.co/docs/reference/elastic-cli)). The docs call it "a technical preview" under "active development", with not all APIs available as commands. No 9.6.0 release note mentions it and the pages state no Stack version, so I do not present it as new in 9.6.

Install needs Node.js 22.12.0 or later. The [quickstart](https://www.elastic.co/docs/reference/elastic-cli/cli/quickstart) condenses to the commands below. `read -rs` takes the API key at a hidden prompt, and you replace `<elasticsearch-url>` with your own Elasticsearch endpoint:

```bash
npm install -g @elastic/cli
read -rs ELASTIC_API_KEY
elastic config context add quickstart \
  --es-url "<elasticsearch-url>" \
  --es-api-key "$ELASTIC_API_KEY"
unset ELASTIC_API_KEY
elastic --use-context quickstart es cat indices
```

---

## ECK 3.6.0: What Changed for Kubernetes Operators

### Elasticsearch PKI Authentication

Setting `spec.auth.pki.enabled: true` with `spec.http.tls.client.authentication: true` creates the `eck_managed_pki` realm. The notes say: "This feature requires Elasticsearch 9.6.0 or later and an Enterprise license." The [ECK PKI guide](https://www.elastic.co/docs/deploy-manage/security/k8s-es-pki-authentication) says the realm is a static setting, so enabling it on an existing cluster triggers a rolling restart.

### Kibana Background Task Isolation

`spec.backgroundTasks` runs Kibana background tasks in a second Deployment, with `status.pools` reporting health. The notes say: "This feature requires Kibana 8.16.0 or later and an Enterprise license."

### Helm Charts as OCI Artifacts

Charts are "published as signed OCI artifacts at docker.elastic.co/eck-charts." This is in addition to the existing Helm repository. Use an `oci://` URL with `--version`. Helm 4 server-side apply users should run their usual `helm upgrade` once with `--force-conflicts`.

### Operator and Logstash Behavior

`--enforce-rbac-on-refs` now accepts `false`, `true` and `all`. The release notes say `true` becomes an alias for `all` in a future release. `ssl.reload.automatic: true` is the default for Logstash 9.5.0 and later.

---

## Upgrade Notes

### Elasticsearch Breaking Changes

The [breaking changes page](https://www.elastic.co/docs/release-notes/elasticsearch/breaking-changes) lists titles only, with no impact text. The five entries are "Lifecycle features skip lookup indices", "Introducing configurable limits to ingest pipelines", "Add array and binary fields API formats to dense_vector field", "Introduce the setting to enable minimum lifecycle" and "Migrate metrics data streams' default lifecycle management to DLM". If you run metrics data streams, read the last entry first. Its title says nothing about existing streams.

### Elasticsearch Deprecations

The [deprecations page](https://www.elastic.co/docs/release-notes/elasticsearch/deprecations) lists these 9.6.0 deprecations:

- Cross-cluster chaining.
- `index.number_of_routing_shards`, which no longer affects document routing for indices created in 9.4.0 and later.
- The `disable_chunked_encoding` S3 setting. The Upgrade Assistant now reports deprecated S3 client configuration.

### Known Issues in 9.6.0

The [Elasticsearch known issues page](https://www.elastic.co/docs/release-notes/elasticsearch/known-issues) lists four entries:

- **Cluster state encryption password.** A node without `cluster.state.encryption.active_password_id` and its matching password "can't save cluster state to disk once the cluster state encryption key exists." If most master-eligible nodes are affected, "the cluster has no elected master." The page says "A fix is in progress" and lists no fixed version.
- **`simple_pattern` tokenizer.** A regex that does not compile to a DFA, such as `ab|ac`, fails on 9.x and breaks shard opens. The fix ships in 9.5.7, 9.6.1 and 9.7.0, and Elastic recommends "upgrading directly to a fixed version."
- **KNN followed by STATS.** The query fails with "Knn function must be used with a LIMIT clause after it." Put `LIMIT` right after the KNN filter and before `STATS`.
- **Inline `TO_DENSE_VECTOR` in KNN.** It returns no rows or fails. Convert with `EVAL` first. The release notes list a fix, yet three docs pages still describe it as broken in 9.6.0, so treat it as broken.

### Elastic Agent Breaking Changes

The Elastic Agent 9.6.0 [breaking changes page](https://www.elastic.co/docs/release-notes/elastic-agent/breaking-changes) lists nine entries, all for Elastic Agent configured as an OTel Collector or the EDOT Collector. Four need a check first. Removed settings on the Elasticsearch exporter (`mapping::mode`, `retry::max_requests`, `logs_dynamic_index`, `metrics_dynamic_index`, `traces_dynamic_index`) and removed deprecated HTTP keep-alive settings both mean "it fails to load and the Collector does not start." The Kafka receiver in the EDOT Collector no longer accepts `partition_processing.max_buffered_batches`, and the Collector fails to start if the configuration sets it. Use `partition_processing.max_prefetch.batches` instead. The EDOT Collector's Elasticsearch exporter now retries with at-least-once delivery by default, which "can produce duplicate documents."

### Kibana Breaking Changes and Deprecations

The [Kibana breaking changes page](https://www.elastic.co/docs/release-notes/kibana/breaking-changes) details each 9.6.0 entry:

- **Playground removed.** Saved playgrounds are deleted on upgrade. They cannot be exported, so copy prompts, queries and settings first.
- **Workflows routes.** Execution-read routes need the `workflow_read` privilege as well as `workflow_execution_read`. Without it, requests return 403.
- **Email connector.** Nodemailer 9 now verifies HTTPS proxy TLS certificates. The documented workaround is `xpack.actions.ssl.proxyVerificationMode: none`. It skips verification.
- **Fleet.** `additional_datastreams_permissions` must match `<type>-<suffix>`.

A 9.4.0 note caps role `indices[].names` arrays at 100 entries and says to "Upgrade to 9.5.8, 9.6.1, or later to allow up to 1,000 entries."

The [Kibana deprecations page](https://www.elastic.co/docs/release-notes/kibana/deprecations) lists one 9.6.0 entry. Cases `customFields` and the case configuration templates setting are deprecated in favour of `extended_fields` and the case templates API. They "keep working as before." Create templates with `POST /api/cases/templates`.

### Java Client Breaking Changes

The [Java client 9.6.0 notes](https://www.elastic.co/docs/release-notes/elasticsearch/clients/java/9-6-0) say a 16 KiB staging buffer for bulk requests, in the scenario reported in the issue, "halved the CPU usage per document and doubled the indexing rate". They also list breaking changes, including a required `name` on `CreateApiKeyRequest` and a `SemanticTextIndexOptions` union. The `routeSlice` getter now returns a `List<String>`, so code that reads a `String` fails to compile. OTel attributes become `db.operation.parameter.<key>`, and `db.elasticsearch.path_parts.<key>` is no longer emitted. That rename compiles cleanly, so only a manual audit finds it.

### Upgrade Checklist

This is not a full plan. Run the Upgrade Assistant and read the breaking changes pages.

1. **Read the known issues first.** The encryption password entry has no fixed version. The `simple_pattern` fix is in 9.5.7, 9.6.1 and 9.7.0, so upgrade directly to a fixed version.
2. **Decide on Data Federation.** If you do not want it on, add `esql.federation.enabled: false` to every node during the 9.6 rollout.
3. **Decide on exemplars after the upgrade.** Set `xpack.metrics.exemplars.enabled` once the cluster runs 9.6, and check `create_doc` and `auto_configure` on ingest API keys.
4. **Review Kibana.** Export playground contents, check `workflow_read` for API clients, and check email connectors behind an HTTPS proxy.
5. **Check the Agent OTel configuration** for removed exporter settings, the removed Kafka receiver option and duplicate-producing retry defaults.
6. **Update ECK and Java code.** Review `--enforce-rbac-on-refs`, the `--force-conflicts` step, `routeSlice` call sites and OTel attribute names.
7. **Test previews separately** from production paths.

---

## Choosing What to Deploy

| If you are... | Adopt now | Try in a sandbox | Wait |
|---|---|---|---|
| Writing ES\|QL on logs | `FIELD_EXTRACT`, `LIMIT BY`, `HIGHLIGHT` (GA) | `DEDUP`, `DENSE_VECTOR`, KNN on runtime fields | Runtime `match_phrase` until the docs agree |
| Running vector search | Auto-calibration on new `bbq_disk` indices | `dense_vector` query as a recall baseline, kNN evaluation endpoint (experimental) | Inline `TO_DENSE_VECTOR` in KNN |
| An Enterprise operator with S3 data | Review `esql.federation.enabled` | Data Federation (technical preview) | Production workflows on it |
| Sending OTLP or Prometheus metrics | Check exemplars setting and API key privileges | Exemplar ingestion on a test cluster | None stated |
| On Observability Serverless Complete | None | nightshift (Tech Preview, default space) | Not available on ECH or self-managed. Elastic says on-premises options are planned for 2027, "a plan, not a commitment" |
| Running Elastic Security | Nothing to enable by default | AlertZero (technical preview), Manual autonomy | Granting `manage_security` broadly |
| Building agents and automations | Universal Alerting (GA) | Agent Builder connectors, Elastic CLI | Cases attachments API in production |

For the wider AI platform picture, see [Elasticsearch AI Platform](/blog/elasticsearch-ai-platform). For deployment choices at scale, see [Elasticsearch at Scale](/blog/elasticsearch-at-scale).

---

## FAQ

### Is Elastic nightshift available outside Observability Serverless?

No. The docs say it is available on Observability Serverless projects on the Complete tier, in the default space only. The known issues page says it is not available on Elastic Cloud Hosted or self-managed deployments. It is a Tech Preview, and no 9.6.0 release note announces it as a feature.

### Is AlertZero on by default, and what does it cost?

It is off by default. Enable it per space with `securitySolution:enableAlertZero`. Every Worker starts at Manual autonomy. Billing covers workflow executions and Agent Builder executions, plus AI tokens when you use an Elastic Managed LLM. The docs give no dollar figure. AlertZero is a technical preview since 9.6 on Elastic Stack.

### Is the 9.6 ES|QL Data Federation production-ready?

No. Data Federation is "enabled by default in technical preview" and supports `s3` sources only. It needs an Enterprise subscription, and the release note adds a trial license. Keep production workflows off it until it is GA.

### Do I need to reindex to use the 9.6 features?

The docs I read do not say reindexing is required. Auto-calibration is the default only for `bbq_disk` fields in indices created in 9.6 or later, but the setting is updatable on an existing field.

### Where do I set the exemplars setting relative to the upgrade?

After. `xpack.metrics.exemplars.enabled` is a dynamic cluster setting, available once the cluster runs 9.6. Ingestion is on by default, so check ingest API key privileges first.

### What are the 9.6 known issues?

Four on the Elasticsearch page: the cluster state encryption password (no fixed version), the `simple_pattern` tokenizer (fixed in 9.5.7, 9.6.1 and 9.7.0), KNN followed by `STATS`, and inline `TO_DENSE_VECTOR` in KNN. Security lists three more known issues for Elastic Stack 9.6.0, all affecting AlertZero Workers or their access.

---

*Release notes for all components: [Elasticsearch](https://www.elastic.co/docs/release-notes/elasticsearch) · [Kibana](https://www.elastic.co/docs/release-notes/kibana) · [Elastic Security](https://www.elastic.co/docs/release-notes/security) · [Elastic Agent](https://www.elastic.co/docs/release-notes/elastic-agent) · [ECK](https://www.elastic.co/docs/release-notes/cloud-on-k8s)*
