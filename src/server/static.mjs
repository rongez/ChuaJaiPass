// Static files the server may serve. Anything not listed returns 404.
// CORE: shared code both pages run (statement reading, classifier, engine). CLIENT: the client page.
// TRAINING: the training workspace at /train (the former seller view and demo, merged). Production serves CORE + CLIENT only.
export const CORE=Object.freeze([
 'pass/logo.svg','pass/charts.mjs','pass/charts.css',
 'src/domain/classifier.mjs','src/domain/shop.mjs','src/domain/integrity.mjs','src/domain/evidence.mjs','src/domain/cashflow.mjs',
 'src/config/policy.mjs','src/config/categories.json','src/engine/index.mjs','src/engine/signals.mjs','src/engine/decision.mjs','src/engine/reasons.mjs','src/engine/loan.mjs',
 'src/service/report.mjs','src/governance/audit.mjs',
 'src/ingest/index.mjs','src/ingest/contract.mjs','src/ingest/csv.mjs','src/ingest/adapters/pdf.mjs','src/ingest/adapters/csv.mjs','src/ingest/adapters/yourdata.mjs','src/ingest/adapters/api.mjs',
 'ml/model.mjs','v4/domain.mjs',
 'lab/pdf.mjs','lab/analysis.mjs','lab/model.mjs','lab/weights.mjs','lab/vendor/pdf.min.mjs','lab/vendor/pdf.worker.min.mjs'
])
export const CLIENT=Object.freeze(['web/client/index.html','web/client/client.css','web/client/client.mjs'])
export const TRAINING=Object.freeze([
 'pass/index.html','pass/ui.mjs','pass/style.css','v4/client.mjs','v4/memory.mjs','v4/behavior.mjs','v4/lang.mjs','v4/v4.css',
 'v4/benchmark.json','pass/value.mjs','src/domain/economics.mjs','ml/base.json','ml/stress.json',
 'lab/index.html','lab/ui.mjs','lab/lab.css',
 'index.html','style.css','app.mjs','core.mjs','parser.mjs','kb.mjs'
])
