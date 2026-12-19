// Static files each server may serve. Anything not listed returns 404.
// SHARED is served by both the seller view and the demo; DEMO_ONLY only by the demo.
export const SHARED=Object.freeze([
 'v4/domain.mjs','v4/client.mjs','v4/memory.mjs','v4/behavior.mjs','v4/lang.mjs','v4/v4.css',
 'pass/logo.svg','pass/index.html','pass/ui.mjs','pass/style.css',
 'src/domain/classifier.mjs','src/domain/evidence.mjs',
 'src/config/policy.mjs','src/engine/index.mjs','src/engine/signals.mjs','src/engine/decision.mjs','src/engine/reasons.mjs',
 'src/governance/audit.mjs',
 'ml/model.mjs',
 'lab/pdf.mjs','lab/analysis.mjs','lab/model.mjs','lab/weights.mjs','lab/vendor/pdf.min.mjs','lab/vendor/pdf.worker.min.mjs'
])
export const DEMO_ONLY=Object.freeze([
 'v4/benchmark.json','v4/scenarios.mjs','pass/demo.mjs','pass/value.mjs','ml/base.json','ml/stress.json',
 'lab/index.html','lab/ui.mjs','lab/lab.css','lab/market.pdf','lab/protected.pdf',
 'index.html','style.css','app.mjs','core.mjs','parser.mjs','kb.mjs','sample.csv'
])
