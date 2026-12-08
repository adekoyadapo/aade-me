---
slug: "elasticsearch-whats-new-9-6"
title: "Elasticsearch 9.6: Exemplars and Data Federation"
excerpt: "Elasticsearch 9.6 turns on metric exemplars and ES|QL Data Federation (preview) by default and makes FIELD_EXTRACT GA. Check license and known issues first."
date: "2026-12-08"
tags: ["Elasticsearch", "ES|QL", "Kibana", "Observability", "Kubernetes"]
author: "Ade A."
imageUrl: "/blog/elasticsearch-whats-new-9-6/hero.webp"
imageAlt: "Abstract editorial illustration of a release map with grouped feature areas for Elasticsearch 9.6, including ES|QL, search, ingest, Kibana and ECK"
---

Elasticsearch 9.6 is mostly an ES|QL release. `FIELD_EXTRACT`, `HIGHLIGHT` and `LIMIT BY` reach general availability. `DEDUP`, `DENSE_VECTOR` and KNN on runtime fields arrive in technical preview, and ES|QL Data Federation is now on by default, also in technical preview. Around it sit metric exemplars ingestion (on by default), Universal Alerting in [Kibana](https://www.elastic.co/docs/release-notes/kibana), new OTel Collector components in [Elastic Agent](https://www.elastic.co/docs/release-notes/elastic-agent), and [ECK 3.6.0](https://www.elastic.co/docs/release-notes/cloud-on-k8s).

> **Key Takeaways**
> - ES|QL gets `FIELD_EXTRACT`, `HIGHLIGHT` and `LIMIT BY` as generally available, while `DEDUP`, `DENSE_VECTOR` and KNN on runtime fields are technical preview ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).
> - ES|QL Data Federation is enabled by default in technical preview, and the release notes list an Enterprise or trial license for it ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).
> - Metric exemplars ingestion via OTLP and Prometheus remote write is on by default. The dynamic cluster setting `xpack.metrics.exemplars.enabled` turns it off ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).
> - Kibana 9.6.0 makes Universal Alerting generally available and on by default ([Kibana release notes](https://www.elastic.co/docs/release-notes/kibana)). It also removes the Playground app ([Kibana breaking changes](https://www.elastic.co/docs/release-notes/kibana/breaking-changes)).
> - Elastic Agent configured as an OTel Collector gains the Adaptive Tail Sampling processor and the Syslog receiver ([Elastic Agent release notes](https://www.elastic.co/docs/release-notes/elastic-agent)).
> - ECK 3.6.0 adds Elasticsearch PKI authentication, which needs Elasticsearch 9.6.0 or later and an Enterprise license ([ECK release notes](https://www.elastic.co/docs/release-notes/cloud-on-k8s)).

<picture>
<source media="(max-width: 600px)" srcset="/blog/elasticsearch-whats-new-9-6/release-map-mobile.svg">
<img src="/blog/elasticsearch-whats-new-9-6/release-map.svg" alt="Elasticsearch 9.6 features grouped by area, labelled generally available or technical preview" style="width:100%;height:auto">
</picture>

This post is based on the 9.6.0 sections of the Elastic release notes. It also draws on the Elasticsearch known issues, Elastic Agent breaking changes and Kibana deprecations pages. The Elasticsearch breaking changes and deprecations pages list titles only. The map above is a subset. Where the docs state no status for a feature, I state none either. For the previous release, see [What's New in Elasticsearch 9.5](/blog/elasticsearch-whats-new-9-5).

## GA vs Technical Preview at a Glance

The table lists the status-labelled items I found in the 9.6.0 sections. It does not list unlabelled items, and this post assigns no label to them.

<div style="overflow-x:auto">

| Feature | Area | Status in 9.6.0 | Source |
|---|---|---|---|
| `FIELD_EXTRACT` | ES\|QL | Generally available | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| `HIGHLIGHT` | ES\|QL | Generally available | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| `LIMIT BY` | ES\|QL | Generally available | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| `DEDUP` | ES\|QL | Technical preview | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| `DENSE_VECTOR` | ES\|QL | Technical preview | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| KNN on runtime fields | ES\|QL | Technical preview | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| `match_phrase` on runtime expressions | ES\|QL | Technical preview | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| Data Federation | ES\|QL | Technical preview, on by default | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| `double_range` fields | ES\|QL | Technical preview | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| `unmapped_fields="LOAD_ALL"` | ES\|QL | Preview setting | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| kNN recall evaluation endpoint for `bbq_disk` fields | Search | Experimental | [Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch) |
| Universal Alerting | Kibana | Generally available, on by default | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |
| Discover sessions API | Kibana | Generally available | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |
| Read-only graph view | Kibana | Generally available | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |
| Cases workflow triggers | Kibana | Generally available | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |
| Agent Builder connectors | Kibana | Technical preview | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |
| Cases attachments APIs | Kibana | Technical preview | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |
| Kubernetes connector | Kibana | Technical preview | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |
| Sublime Security connector | Kibana | Technical preview | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |
| `POST /api/chat/message` endpoint | Kibana | Experimental | [Kibana release notes](https://www.elastic.co/docs/release-notes/kibana) |

</div>

## ES|QL: GA Features and a Wave of Previews

ES|QL has the most entries in the 9.6.0 Elasticsearch notes, about half of the Features and enhancements list by my count. One setting, `unmapped_fields="LOAD_ALL"`, is labelled a preview setting. The table above has the rest.

### FIELD_EXTRACT Reads Flattened Sub-Fields

`FIELD_EXTRACT` is a function, and it is generally available in 9.6.0. The release notes say ES|QL "can now read flattened fields and pull out their sub-fields with the FIELD_EXTRACT function, which is now generally available" ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).

The release notes give no syntax, so take the exact call from the [ES|QL flattened field reference](https://www.elastic.co/docs/reference/query-languages/esql/esql-flattened-fields). That page labels KNN on `FIELD_EXTRACT` values "Preview since 9.6" and lists a known issue: inline `TO_DENSE_VECTOR` in KNN returns no rows or fails in 9.6.0 (issue #163402). Keep that combination out of production.

### HIGHLIGHT and LIMIT BY Reach GA

The 9.6.0 notes carry GA entries for both commands ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)). The command pages are the [HIGHLIGHT reference](https://www.elastic.co/docs/reference/query-languages/esql/commands/highlight) and the [LIMIT reference](https://www.elastic.co/docs/reference/query-languages/esql/commands/limit).

The notes carry two `HIGHLIGHT` entries: the GA entry and a separate "Release the HIGHLIGHT command" entry. They do not say what status the command held before 9.6. If you built on it earlier, read both entries.

`LIMIT BY` was in preview in 9.4 and 9.5 and is generally available from 9.6, according to the [LIMIT reference](https://www.elastic.co/docs/reference/query-languages/esql/commands/limit). Its release note is a title only.

### The Preview Features

These ES|QL items are technical preview in 9.6.0 ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)):

- **`DEDUP`**: "Release DEDUP command in technical preview."
- **`DENSE_VECTOR`**: "The DENSE_VECTOR command is now available in technical preview."
- **KNN on runtime fields**: "Release ES|QL KNN on runtime fields in Technical Preview."
- **`match_phrase` on runtime expressions**: "This functionality is in technical preview and may be changed or removed in a future release."
- **`double_range` fields**: "Add ES|QL support for double_range fields in technical preview."

Keep them out of dashboards and alert rules that other teams depend on.

The release notes also add the preview setting `unmapped_fields="LOAD_ALL"` ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)). I state no firmer status than "preview setting".

### ES|QL Data Federation Is On by Default, in Preview

The 9.6.0 highlight reads: "ES|QL Data Federation is now enabled by default in technical preview." The notes list an Enterprise or trial license for it ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)). Kibana lists it as technical preview too.

Read the [ES|QL Data Federation page](https://www.elastic.co/docs/reference/query-languages/esql/esql-data-federation) for settings and limits before pointing the feature at production data.

To turn it off, the Data Federation page says to set `esql.federation.enabled: false` in the Elasticsearch configuration on every node. It is "a static setting: restart each node after changing it", and the cluster settings API cannot change it.

<!-- [UNIQUE INSIGHT] -->
A preview feature that is also on by default is the combination most likely to surprise an operator. Data Federation is enabled by default and labelled technical preview in the same release-note sentence. The table above shows the label for each item I found labelled in these notes.

## Search and Vector: Exact Scoring and New Aggregations

Among the Search entries, the only label I found is "experimental" on a kNN recall evaluation endpoint for `bbq_disk` fields. Items that stand out are the `dense_vector` query and PyTorch model sandboxing.

### dense_vector Query for Exact Scoring

The notes add a `dense_vector` query "for exact NN scoring" ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)). If you tune approximate search with quantization, the [BBQ and DiskBBQ post](/blog/elasticsearch-bbq-diskbbq-vector-search) covers that side. An exact query gives you a ground truth to measure recall against. I would use it that way first, on a sample of your own data. That is my suggestion, not something the notes state.

### PyTorch Model Sandboxing

The sandboxing entry carries the most operational detail. The notes say Elasticsearch implements "optional sandboxing for PyTorch models controlled by the `xpack.ml.trained_models.sandbox_enabled` setting (default false in 9.6)" ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).

The feature is optional and off by default. If you load PyTorch models you did not train yourself, decide whether to turn it on. The entry does not say whether the setting is dynamic, so check its reference page first.

### Also in 9.6

These entries give titles only and no status label ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).

- A Roaring bitmap aggregation.
- A Tencent Cloud inference service and a `document_extraction` task type.
- PromQL `histogram_fraction` for native histograms.

## Ingest and TSDS: Metric Exemplars

Metric exemplars are the main ingest change. Ingestion of exemplars through OTLP and Prometheus remote write is enabled by default in 9.6. One dynamic cluster setting controls it. The [Prometheus remote write API page](https://www.elastic.co/docs/api/elasticsearch/operation/operation-prometheus-remote-write) says exemplars route to `exemplars-*` data streams "in 9.6 and later".

The notes say: "Ingestion is enabled by default and can be turned off with the dynamic cluster setting xpack.metrics.exemplars.enabled" ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)). Neither source gives a status label, so I give none.

The sources describe the ingest side only, and I did not check how Kibana presents exemplars. If you already send OTLP metrics to the cluster, expect exemplar ingestion to start after the upgrade. API keys used for ingestion need `create_doc` and `auto_configure` on `exemplars-*`, so check them before you upgrade ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).

### Turning Exemplars Off

The setting is dynamic ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)), so a cluster settings call is enough and no restart is needed. Run this after the cluster is on 9.6. Run it in Kibana Dev Tools:

```json
PUT _cluster/settings
{
  "persistent": {
    "xpack.metrics.exemplars.enabled": false
  }
}
```

Set it back to `true` to re-enable ingestion. The sources give no storage figures, so measure the cost on your own metrics indices.

For more on getting data in, see [Getting Data into Elasticsearch](/blog/getting-data-into-elasticsearch).

### Java Client: Faster Bulk Requests

A 16 KiB staging buffer "halved the CPU usage per document and doubled the indexing rate" ([Java client 9.6.0 release notes](https://www.elastic.co/docs/release-notes/elasticsearch/clients/java/9-6-0)).

That figure comes from the scenario reported in the linked issue, for a bulk request with a few thousand small documents. The notes give no hardware details, so run the same load before and after and compare CPU per document. The page also lists breaking changes, covered under [Java Client Breaking Changes](#java-client-breaking-changes).

## Kibana 9.6: Universal Alerting, Agent Builder Connectors, Undo and Redo

Kibana 9.6.0 promotes several items to GA, including Universal Alerting, the Discover sessions API, the read-only graph view and Cases workflow triggers. The 9.6.0 release also removes the Playground app ([Kibana breaking changes](https://www.elastic.co/docs/release-notes/kibana/breaking-changes)).

### Universal Alerting Is GA and On by Default

The release note reads: "Make Universal Alerting generally available and turn it on by default" ([Kibana release notes](https://www.elastic.co/docs/release-notes/kibana)). The feature is ES|QL-based alerting.

The notes do not give the old default, so test the upgrade in staging if you manage alerting rules as code.

For alerting around the cluster itself, the [Elasticsearch Stack Monitoring post](/blog/elasticsearch-stack-monitoring) covers rule design.

### Technical Preview Items in Kibana

These Kibana items are technical preview ([Kibana release notes](https://www.elastic.co/docs/release-notes/kibana)):

- **Agent Builder connectors**: "Make connectors in Agent Builder available as a technical preview."
- **Cases attachments APIs**: public APIs under `/api/cases/{caseId}/attachments`.
- **Kubernetes connector**.
- **Sublime Security connector**.

If you script Cases, a preview API is a poor foundation for production automation. Kibana also lists an experimental `POST /api/chat/message` endpoint. Dashboards gain undo and redo, "available using the toolbar and keyboard shortcuts".

## Elastic Agent and the OTel Collector

Elastic Agent 9.6.0 adds components to the OTel Collector configuration and new Kafka output authentication methods. The notes give none of them a status label ([Elastic Agent release notes](https://www.elastic.co/docs/release-notes/elastic-agent)).

- **Adaptive Tail Sampling processor**: added to Elastic Agent configured as an OTel Collector.
- **Syslog receiver**: also added to Elastic Agent configured as an OTel Collector.
- **sigv4auth extension** and a **Prometheus remote write v1 receiver for EDOT**: the first added to Elastic Agent configured as an OTel Collector, the second to EDOT.
- **Kafka output OAuth2**: "Support OAuth2 authentication for the Kafka output." Kerberos authentication for Kafka outputs in the OTel runtime is also added.

The notes do not describe how the Adaptive Tail Sampling processor behaves, so read its documentation before relying on it.

For how collectors, gateways and Streams fit together, see [Observability with Elasticsearch and EDOT](/blog/observability-with-elasticsearch-edot).

The Elastic Agent 9.6.0 [breaking changes page](https://www.elastic.co/docs/release-notes/elastic-agent/breaking-changes) lists nine entries, all for Elastic Agent configured as an OTel Collector or the EDOT Collector. Three need a check before you roll out. Removed settings on the Elasticsearch exporter (`mapping::mode`, `retry::max_requests`, `logs_dynamic_index`, `metrics_dynamic_index`, `traces_dynamic_index`) and the removed deprecated HTTP keep-alive settings both mean "it fails to load and the Collector does not start." The Elasticsearch exporter in the EDOT Collector now retries with at-least-once delivery by default, which "can produce duplicate documents." The other six cover Azure Monitor units now in UCUM, `error.message` no longer emitted by the Azure encoding extension, a stricter Prometheus remote write receiver, the removed Kafka receiver option `partition_processing.max_buffered_batches`, a 256 MiB decompressed-object limit on the AWS S3 receiver, and `gcp.cloud_run.job.task_index` as an integer.

## ECK 3.6.0

ECK 3.6.0 highlights include Elasticsearch PKI authentication, Kibana background task isolation and Helm charts published as signed OCI artifacts. Logstash pipeline improvements and operator health probes also ship. PKI authentication and background task isolation both need an Enterprise license ([ECK release notes](https://www.elastic.co/docs/release-notes/cloud-on-k8s)).

### Elasticsearch PKI Authentication

The `eck_managed_pki` feature is listed in ECK 3.6.0. The notes say: "This feature requires Elasticsearch 9.6.0 or later and an Enterprise license." You cannot adopt it on 9.5 clusters, even with the new operator. The [ECK PKI authentication guide](https://www.elastic.co/docs/deploy-manage/security/k8s-es-pki-authentication) describes the setup. It says the PKI realm "is a static setting, so enabling or disabling it on an existing cluster triggers a rolling restart of the Elasticsearch nodes."

### Kibana Background Task Isolation

`spec.backgroundTasks` isolates Kibana background tasks. The notes say: "This feature requires Kibana 8.16.0 or later and an Enterprise license." The floor is lower than for PKI, so it may apply to clusters still on older versions. Each pool has its own count, resources, config overlay and pod template, and `status.pools` reports pool health.

### Helm Charts as Signed OCI Artifacts

Charts are "now published as signed OCI artifacts at docker.elastic.co/eck-charts." The notes say this is in addition to the existing Helm repository, so the existing Helm repository still works. If your policy requires signed artifacts, pull from the OCI path with an `oci://` URL.

### Behavior Changes

The same release notes list these behavior changes:

- `--enforce-rbac-on-refs` now covers all cross-namespace associations. The accepted values are `false`, `true` and `all`.
- Helm 4 server-side apply users should run `helm upgrade` once with `--force-conflicts`.
- Logstash 9.5 and later gets a new `ssl.reload.automatic` default.

Multi-namespace ECK users with RBAC should check the first one before upgrading the operator.

## Breaking Changes and Deprecations in 9.6

The Elasticsearch 9.6.0 breaking changes and deprecations pages list titles only. Treat each Elasticsearch item below as a pointer to read, not a conclusion. The Kibana page gives details, impact and action for each entry.

### Elasticsearch Breaking Changes

The [Elasticsearch breaking changes page](https://www.elastic.co/docs/release-notes/elasticsearch/breaking-changes) lists these 9.6.0 entries:

| Area | Title |
|---|---|
| ILM | Lifecycle features skip lookup indices |
| Ingest | Introducing configurable limits to ingest pipelines |
| Search | Add array and binary fields API formats to dense_vector field |
| TSDB | Introduce the setting to enable minimum lifecycle |
| TSDB | Migrate metrics data streams' default lifecycle management to DLM |

If you run metrics data streams, read the last entry first. "Migrate metrics data streams' default lifecycle management to DLM" names a change to how those streams are managed by default. The title says nothing about existing streams, so check the full entry. Reading it first is my suggestion.

### Elasticsearch Deprecations

The [deprecations page](https://www.elastic.co/docs/release-notes/elasticsearch/deprecations) lists these 9.6.0 entries:

- Cross-cluster chaining is marked as deprecated.
- The `index.number_of_routing_shards` setting is deprecated. The entry adds that it no longer affects document routing for indices created in Elasticsearch 9.4.0 and later.
- The `disable_chunked_encoding` S3 setting is deprecated.
- The Upgrade Assistant now reports deprecated S3 client configuration.

The 9.6.0 notes also add a deprecation warning for `deployment_id` values that are not safe as a single filesystem path component ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)). The notes say such values "remain accepted until a future release."

### Carried Over From 9.5 Patch Releases

Items from earlier 9.5 patch releases sit on the same deprecations page. 9.5.6 lists "Deprecate running with Java 21-24," and 9.5.3 lists "Deprecate the legacy monitoring REST APIs" ([Elasticsearch deprecations](https://www.elastic.co/docs/release-notes/elasticsearch/deprecations)). The titles do not say who is affected, so check your nodes' Java version. If you still use the legacy monitoring APIs, check the [Stack Monitoring post](/blog/elasticsearch-stack-monitoring) for collection options.

### Kibana Breaking Changes

The [Kibana breaking changes page](https://www.elastic.co/docs/release-notes/kibana/breaking-changes) lists these 9.6.0 entries:

- **Playground removed.** The Playground app is removed, and saved playgrounds are deleted on upgrade.
- **Workflows routes.** Execution-read routes need the `workflow_read` privilege as well as `workflow_execution_read`. Without it, requests return 403.
- **Email connector.** Nodemailer 9 now verifies HTTPS proxy TLS certificates. The documented workaround is `xpack.actions.ssl.proxyVerificationMode: none`.
- **Fleet.** `additional_datastreams_permissions` must match `<type>-<suffix>`.

Saved playgrounds cannot be exported, so copy the prompts, queries and settings you want to keep before the upgrade. The email workaround skips proxy certificate verification, so trusting the proxy certificate is safer. As the workaround appears in `kibana.yml`:

```yaml
xpack.actions.ssl.proxyVerificationMode: none
```

A 9.4.0 note says the `indices[].names` and `remote_indices[].names` arrays in a role are capped at 100 entries, and that you should "Upgrade to 9.5.8, 9.6.1, or later to allow up to 1,000 entries" ([Kibana breaking changes](https://www.elastic.co/docs/release-notes/kibana/breaking-changes)). If you have large role arrays, target 9.6.1 or later rather than 9.6.0.

### Kibana Deprecations

The [Kibana deprecations page](https://www.elastic.co/docs/release-notes/kibana/deprecations) lists one 9.6.0 entry. Cases `customFields` and the case configuration templates setting are deprecated in favour of `extended_fields` and the case templates API. The page says they "keep working as before" and the API reference marks them as deprecated. If you script Cases, create templates with `POST /api/cases/templates`.

### Java Client Breaking Changes

The [Java client 9.6.0 release notes](https://www.elastic.co/docs/release-notes/elasticsearch/clients/java/9-6-0) list more breaking changes than the two below, including a required `name` on `CreateApiKeyRequest`, renamed types, and changed failure types in reindex and by-query responses. Two are easy to miss. `routeSlice("value")` still compiles in 9.6.0, but its getter now returns a `List<String>`, so code that reads it as a `String` fails to compile. OTel attributes become `db.operation.parameter.<key>`. That rename compiles, so check dashboards and alerts that use the old attribute names.

## What Should You Check Before Upgrading to 9.6?

The checklist uses only items the release notes name. It is not a complete upgrade plan. Run the Upgrade Assistant and read the full breaking changes pages for your version path.

1. **Read the Elasticsearch breaking changes.** Start with TSDB lifecycle and ingest pipeline limits, since the titles suggest effects on metrics and ingest ([Elasticsearch breaking changes](https://www.elastic.co/docs/release-notes/elasticsearch/breaking-changes)).
2. **Decide on exemplars.** Ingestion is on by default. Leave it on, or set `xpack.metrics.exemplars.enabled` to `false` after you upgrade to 9.6 ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).
3. **Check S3 snapshot settings.** Look at the Upgrade Assistant report and the deprecated `disable_chunked_encoding` setting ([Elasticsearch deprecations](https://www.elastic.co/docs/release-notes/elasticsearch/deprecations)).
4. **Review Kibana.** Copy playground contents out first. Check workflow API clients for the `workflow_read` privilege and email connectors behind an HTTPS proxy ([Kibana breaking changes](https://www.elastic.co/docs/release-notes/kibana/breaking-changes)).
5. **Check Fleet.** Confirm that `additional_datastreams_permissions` values match `<type>-<suffix>` ([Kibana breaking changes](https://www.elastic.co/docs/release-notes/kibana/breaking-changes)).
6. **Plan the Kibana version.** If you use large role arrays, target 9.6.1 or later ([Kibana breaking changes](https://www.elastic.co/docs/release-notes/kibana/breaking-changes)).
7. **Read the known issues.** The cluster state encryption password entry lists no fixed version; the page says a fix is in progress. The `simple_pattern` entry is the one fixed in 9.5.7, 9.6.1 and 9.7.0 ([Elasticsearch known issues](https://www.elastic.co/docs/release-notes/elasticsearch/known-issues)).
8. **Update ECK.** Review `--enforce-rbac-on-refs` and the `--force-conflicts` step for Helm 4 server-side apply ([ECK release notes](https://www.elastic.co/docs/release-notes/cloud-on-k8s)).
9. **Test the preview features separately.** The technical preview items in the table above, including `DEDUP`, `DENSE_VECTOR` and Data Federation, stay out of production paths until they are GA ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).
10. **Update Java client code.** Check `routeSlice` call sites that read the value as a `String`, and OTel attribute names ([Java client release notes](https://www.elastic.co/docs/release-notes/elasticsearch/clients/java/9-6-0)).
11. **Check the Elastic Agent OTel Collector configuration.** Look for the removed Elasticsearch exporter and HTTP keep-alive settings, and for exporter retry defaults that can duplicate documents ([Elastic Agent breaking changes](https://www.elastic.co/docs/release-notes/elastic-agent/breaking-changes)).

### Known issues in 9.6.0

The [Elasticsearch known issues page](https://www.elastic.co/docs/release-notes/elasticsearch/known-issues) lists four entries for 9.6.0:

- **Cluster state encryption password.** A node without the cluster state encryption password "can't save cluster state to disk once the cluster state encryption key exists". Updates to cluster settings, snapshots and SLM and ILM steps "can fail", and if most master-eligible nodes are affected, the cluster has no elected master. The page says "A fix is in progress."
- **`simple_pattern` tokenizer.** A regex that does not compile to a Deterministic Finite Automaton fails to instantiate on 9.x, so shards of indices that use it cannot open. The page lists the fix in 9.5.7, 9.6.1 and 9.7.0 and recommends "upgrading directly to a fixed version."
- **KNN followed by STATS.** The query fails with "Knn function must be used with a LIMIT clause after it". The workaround is an explicit `LIMIT` right after the KNN filter and before `STATS`.
- **Inline `TO_DENSE_VECTOR` in KNN.** Covered under [FIELD_EXTRACT](#field_extract-reads-flattened-sub-fields).

## FAQ

### Is Elasticsearch 9.6 released?

Yes. The Elasticsearch, Kibana and Elastic Agent release notes carry 9.6.0 sections, the Java client has a 9.6.0 page, and the ECK release notes have a 3.6.0 section. I did not find a release date in the text I read, so I do not state one. Features carry individual statuses, so "9.6 is out" does not mean every feature is GA.

### Which ES|QL features are GA in 9.6, and which are in technical preview?

`FIELD_EXTRACT`, `HIGHLIGHT` and `LIMIT BY` are generally available. `DEDUP`, `DENSE_VECTOR` and KNN on runtime fields are among the technical preview items. See the table above for the labelled items ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).

### Are metric exemplars on by default in 9.6?

Yes. The dynamic cluster setting `xpack.metrics.exemplars.enabled` turns ingestion off ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)).

### Does ES|QL Data Federation need a license?

The release notes list an Enterprise or trial license for it ([Elasticsearch release notes](https://www.elastic.co/docs/release-notes/elasticsearch)). Check the [Data Federation page](https://www.elastic.co/docs/reference/query-languages/esql/esql-data-federation) for limits.

### What does ECK 3.6.0 require from the Elasticsearch version?

PKI authentication (`eck_managed_pki`) needs Elasticsearch 9.6.0 or later. Kibana background task isolation needs Kibana 8.16.0 or later. Both need an Enterprise license ([ECK release notes](https://www.elastic.co/docs/release-notes/cloud-on-k8s)).

### What do the 9.6 breaking changes mean for my cluster?

The Elasticsearch breaking changes page gives titles only, with no impact text, so I cannot say. The Kibana page is more specific: the Playground app is removed, and saved playgrounds are deleted on upgrade and cannot be exported ([Kibana breaking changes](https://www.elastic.co/docs/release-notes/kibana/breaking-changes)).
