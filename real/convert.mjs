// Convert a Thai bank statement export (CSV, saved locally) into the ChuaJai Pass schema.
// Runs fully offline. Masks account numbers, long reference numbers and any names you list.
// Usage: node real/convert.mjs <bank_export.csv> [--mask "name1,name2"] [--out real/work]
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {classify, labels} from '../core.mjs'

const args = process.argv.slice(2)
if (!args[0]) { console.error('Usage: node real/convert.mjs <bank_export.csv> [--mask "name1,name2"] [--out real/work]'); process.exit(1) }
const opt = k => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : undefined }
const maskNames = (opt('--mask') || '').split(',').map(s => s.trim()).filter(Boolean)
const outDir = opt('--out') || new URL('./work/', import.meta.url).pathname
mkdirSync(outDir, {recursive: true})

let raw = readFileSync(args[0], 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n')
if (raw.includes('�')) console.warn('Warning: unreadable characters. Re-save the file as "CSV UTF-8".')

// --- CSV parsing with quotes; auto-detect delimiter ---
const firstLines = raw.split('\n').slice(0, 30).join('\n')
const delim = [',', ';', '\t'].map(d => [d, firstLines.split(d).length]).sort((a, b) => b[1] - a[1])[0][0]
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false; else cell += c }
    else if (c === '"') q = true
    else if (c === delim) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.map(r => r.map(s => s.trim()))
}
const rows = parseCSV(raw)

// --- find header row and columns (Thai/English synonyms) ---
const syn = {
  date: /^(date|transaction date|trans\.? ?date|วันที่|วันที่ทำรายการ|วัน)/i,
  time: /^(time|เวลา)/i,
  desc: /(description|details?|transaction|รายการ|รายละเอียด|ประเภท|channel|ช่องทาง)/i,
  amount: /^(amount|จำนวนเงิน|จํานวนเงิน)$/i,
  credit: /(deposit|credit|in$|ฝาก|เงินเข้า|รับ)/i,
  debit: /(withdraw|debit|out$|ถอน|เงินออก|จ่าย)/i,
}
let h = -1, col = {}
for (let i = 0; i < Math.min(rows.length, 40); i++) {
  const r = rows[i], c = {}
  r.forEach((name, j) => {
    for (const k of ['date', 'time', 'amount', 'credit', 'debit']) if (c[k] === undefined && syn[k].test(name)) c[k] = j
    if (c.desc === undefined && syn.desc.test(name) && ![c.date, c.credit, c.debit, c.amount].includes(j)) c.desc ??= j
  })
  if (c.date !== undefined && (c.amount !== undefined || c.credit !== undefined)) { h = i; col = c; break }
}
if (h < 0) { console.error('Could not find a header row with a date column and amount (or deposit/withdrawal) columns.\nRename the header cells to: date, description, deposit, withdrawal  (or date, description, amount) and run again.'); process.exit(1) }
// description = all remaining text columns joined, if no explicit one
const descCols = col.desc !== undefined ? [col.desc] : rows[h].map((_, j) => j).filter(j => ![col.date, col.time, col.amount, col.credit, col.debit].includes(j))

// --- value parsing ---
const thMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
function toDate(s) {
  s = s.trim(); let d, m, y
  let r = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (r) [, y, m, d] = r
  else if ((r = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) [, d, m, y] = r
  else if ((r = s.match(/^(\d{1,2})\s*([ก-๙.]+)\s*(\d{2,4})/))) { d = r[1]; m = thMonths.indexOf(r[2]) + 1; y = r[3]; if (!m) return null }
  else return null
  y = +y; if (y < 100) y += y > 50 ? 2500 : 2000   // 2-digit: 69 -> 2569 (BE), 26 -> 2026
  if (y > 2400) y -= 543                            // Buddhist Era -> CE
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return Number.isFinite(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso ? iso : null
}
function toNum(s) {
  if (!s) return 0
  let neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s)
  const n = Number(s.replace(/[(),฿\s+-]|THB|บาท/gi, ''))
  return Number.isFinite(n) ? (neg ? -n : n) : NaN
}
// masking: names you list, then any run of 4+ digits (account/ref/phone) -> removed
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function clean(s) {
  for (const n of maskNames) s = s.replace(new RegExp(esc(n), 'gi'), ' NAME ')
  s = s.replace(/[xX*]*\d[\dxX*\- ]{3,}/g, ' ')       // account numbers, references, phone numbers
  s = s.replace(/[^a-zA-Zก-๙ ]+/g, ' ')                // app schema: letters and spaces only
  return s.replace(/\s+/g, ' ').trim().slice(0, 60) || 'NO DESCRIPTION'
}

const out = [], skipped = []
for (let i = h + 1; i < rows.length; i++) {
  const r = rows[i]; if (!r.some(Boolean)) continue
  const date = toDate(r[col.date] || '')
  let amt = col.amount !== undefined ? toNum(r[col.amount]) : toNum(r[col.credit]) - Math.abs(toNum(r[col.debit]))
  if (!date || !Number.isFinite(amt) || amt === 0) { skipped.push(i + 1); continue }
  const original = descCols.map(j => r[j] || '').join(' ')
  const description = clean(original)
  const cents = Math.round(amt * 100)
  const [label] = classify({desc: description.toUpperCase(), cents})
  out.push({date, description, amount: (cents / 100).toFixed(2), rule: labels[label]})
}
if (!out.length) { console.error('No transactions read. Check the header row and date format.'); process.exit(1) }

const appCsv = 'date,description,amount\n' + out.map(o => [o.date, o.description, o.amount].join(',')).join('\n') + '\n'
const labelCsv = 'date,description,amount,rule_label,true_label,note\n' + out.map(o => [o.date, o.description, o.amount, o.rule, '', ''].join(',')).join('\n') + '\n'
writeFileSync(outDir + '/statement_for_app.csv', appCsv)
writeFileSync(outDir + '/statement_to_label.csv', labelCsv)
console.log(`Read ${out.length} transactions (${out[0].date} to ${out[out.length - 1].date}); skipped ${skipped.length} non-transaction lines${skipped.length ? ' (e.g. line ' + skipped.slice(0, 5).join(', ') + ')' : ''}.`)
console.log('Columns used:', JSON.stringify({header_row: h + 1, ...Object.fromEntries(Object.entries(col).map(([k, v]) => [k, rows[h][v]])), description_from: descCols.map(j => rows[h][j])}))
console.log('Wrote', outDir + '/statement_to_label.csv  (fill true_label: sale / own / refund / other)')
console.log('Wrote', outDir + '/statement_for_app.csv  (for the web app)')
console.log('Check a few rows by eye: names and account numbers must be gone before you share anything.')
