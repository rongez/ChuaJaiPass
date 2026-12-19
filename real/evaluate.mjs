// Evaluate the ChuaJai Pass rules on YOUR hand-labelled statement. Runs offline; prints a report.
// Usage: node real/evaluate.mjs real/work/statement_to_label.csv [--test-from YYYY-MM]
// true_label values: sale | own | refund | other   (Thai also accepted: ขาย | โอนตัวเอง | คืนเงิน | อื่น)
import {readFileSync, writeFileSync} from 'node:fs'
import {classify, baseline, labels} from '../core.mjs'
const [file, ...rest] = process.argv.slice(2)
if (!file) { console.error('Usage: node real/evaluate.mjs <labelled.csv> [--test-from YYYY-MM]'); process.exit(1) }
const testFrom = rest[rest.indexOf('--test-from') + 1] && rest.includes('--test-from') ? rest[rest.indexOf('--test-from') + 1] : null
const map = {sale: 0, 'qr sale': 0, 'ขาย': 0, own: 1, own_transfer: 1, 'โอนตัวเอง': 1, refund: 2, refund_reversal: 2, 'คืนเงิน': 2, other: 3, 'อื่น': 3}
const lines = readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r/g, '').split('\n').filter(Boolean)
const head = lines[0].split(','), ix = k => head.indexOf(k)
if (ix('true_label') < 0) { console.error('Need a true_label column (use statement_to_label.csv from convert.mjs).'); process.exit(1) }
const rows = [], unlabelled = []
lines.slice(1).forEach((l, n) => {
  const c = l.split(','), t = (c[ix('true_label')] || '').trim().toLowerCase()
  if (!(t in map)) { unlabelled.push(n + 2); return }
  const r = {date: c[ix('date')], desc: (c[ix('description')] || '').toUpperCase(), cents: Math.round(Number(c[ix('amount')]) * 100), y: map[t]}
  if (!testFrom || r.date.slice(0, 7) >= testFrom) rows.push(r)
})
if (!rows.length) { console.error('No labelled rows found.'); process.exit(1) }
const out = []
const say = s => { out.push(s); console.log(s) }
say(`ChuaJai Pass · evaluation on YOUR OWN labelled statement (n=${rows.length} rows${testFrom ? ', months from ' + testFrom : ''}; ${unlabelled.length} unlabelled rows skipped)`)
say('One account holder only: this shows failure modes, not general performance.\n')
say('Class counts (truth): ' + labels.map((l, i) => `${l}=${rows.filter(r => r.y === i).length}`).join(' · '))
for (const [name, predict] of [['Priority rules (app)', r => classify(r)[0]], ['QR-first baseline', baseline]]) {
  const p = rows.map(predict)
  say(`\n${name}`)
  let macro = 0, k = 0
  labels.forEach((l, i) => {
    const tp = rows.filter((r, j) => p[j] === i && r.y === i).length, pp = p.filter(x => x === i).length, ap = rows.filter(r => r.y === i).length
    if (!ap && !pp) return
    const P = pp ? tp / pp : 0, R = ap ? tp / ap : 0, F = P + R ? 2 * P * R / (P + R) : 0
    macro += F; k++
    say(`  ${l.padEnd(22)} precision ${P.toFixed(3)}  recall ${R.toFixed(3)}  (predicted ${pp}, true ${ap})`)
  })
  say(`  Macro-F1 (classes present) ${(macro / k).toFixed(3)}`)
  const sale = (r, lab) => lab === 0 && r.cents > 0 ? r.cents : 0
  const predSales = rows.reduce((s, r, j) => s + sale(r, p[j]), 0)
  const falseSales = rows.reduce((s, r, j) => s + (p[j] === 0 && r.y !== 0 && r.cents > 0 ? r.cents : 0), 0)
  say(`  False-sale amount: ${(falseSales / 100).toLocaleString()} THB = ${predSales ? (100 * falseSales / predSales).toFixed(2) : '0'}% of predicted sales`)
  const months = [...new Set(rows.map(r => r.date.slice(0, 7)))].sort()
  for (const m of months) {
    const R = rows.filter(r => r.date.startsWith(m)), J = rows.map((r, j) => j).filter(j => rows[j].date.startsWith(m))
    const truth = R.reduce((s, r) => s + sale(r, r.y), 0), pred = J.reduce((s, j) => s + sale(rows[j], p[j]), 0)
    say(`  ${m}: true QR sales ${(truth / 100).toLocaleString()} · predicted ${(pred / 100).toLocaleString()} · error ${truth ? (100 * (pred - truth) / truth).toFixed(1) + '%' : 'n/a'}`)
  }
  if (name.startsWith('Priority')) {
    const errs = rows.map((r, j) => [r, p[j]]).filter(([r, q]) => r.y !== q).slice(0, 15)
    say('  First mistakes (truth → rules): ' + (errs.length ? '' : 'none'))
    errs.forEach(([r, q]) => say(`    ${r.date} ${(r.cents / 100).toFixed(2)} "${r.desc}"  ${labels[r.y]} → ${labels[q]}`))
  }
}
const rep = file.replace(/\.csv$/, '') + '_report.txt'
writeFileSync(rep, out.join('\n') + '\n'); console.log('\nSaved', rep)
