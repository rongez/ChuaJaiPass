// Tests for the ideas taken from open-source credit projects (see THIRD_PARTY_NOTICES.md).
import assert from 'node:assert/strict'
import {demo} from '../fixtures/statement.mjs'
import {classify} from '../../src/domain/classifier.mjs'
import {evidence,handoff} from '../../src/domain/evidence.mjs'
import {reasonCodes,decisionRecord,verifyRecord,explain,REASONS} from '../../src/governance/audit.mjs'
import {psi,status,monitor,split,reference,THRESHOLDS} from '../../src/governance/monitor.mjs'

// Reason codes follow handoff() one for one.
const rows=demo();classify(rows,new Set(['P01']))
const s=evidence(rows)
for(const [skipped,verified] of [[0,true],[0,false],[2,true],[3,false]]){
 const blocking=reasonCodes(s,skipped,verified).filter(c=>REASONS[c].blocks)
 assert.equal(blocking.length,handoff(s,skipped,verified).reasons.length)
}
assert.deepEqual(reasonCodes(s,0,true),['CJ11'])
assert.equal(explain(['CJ11'],'th')[0].text,REASONS.CJ11.th)

// The record is stable for the same evidence and breaks when anything changes.
const created='2026-12-19T00:00:00.000Z'
const a=await decisionRecord(rows,s,handoff(s,0,true),{verified:true,created})
const b=await decisionRecord(rows,s,handoff(s,0,true),{verified:true,created})
assert.equal(a.id,b.id)
assert(await verifyRecord(a))
assert.equal(await verifyRecord({...a,result:{...a.result,grade:'A'}}),false)
const edited=rows.map(r=>({...r}));edited[0].override=7
const c=await decisionRecord(edited,evidence(edited),handoff(evidence(edited),0,true),{verified:true,created})
assert.notEqual(c.evidence.fingerprint,a.evidence.fingerprint)
assert(c.reasons.includes('CJ20'))
// Consent is part of the record: changing when consent was given breaks the hash.
const withConsent=await decisionRecord(rows,s,handoff(s,0,true),{verified:true,created,consent:{given:true,at:'2026-12-19T03:00:00.000Z'}})
assert.equal(withConsent.consent.given,true);assert(await verifyRecord(withConsent))
assert.equal(await verifyRecord({...withConsent,consent:{...withConsent.consent,at:'2026-12-20T03:00:00.000Z'}}),false)

// PSI: identical shares give 0, the source's bands give GREEN/AMBER/RED.
assert.equal(psi({x:5,y:5},{x:1,y:1}),0)
assert(psi({x:9,y:1},{x:1,y:9})>THRESHOLDS.psi.red)
assert.equal(status(0.05,THRESHOLDS.psi),'GREEN')
assert.equal(status(0.12,THRESHOLDS.psi),'AMBER')
assert.equal(status(0.30,THRESHOLDS.psi),'RED')
assert.equal(status(0.70,THRESHOLDS.agreement,false),'RED')

// A month written in a new format, with many corrections, is flagged; a repeat of earlier months is not.
const line=(month,text,amount,label,source='checked')=>({month,text,cents:amount*100,time:'',senders:0,label,source})
const old=['2026-09','2026-10'].flatMap(m=>Array.from({length:30},(_,i)=>line(m,i%3?'QR SALE':'SELF TRANSFER',5000+i,i%3?'sale':'own_transfer')))
const same=Array.from({length:30},(_,i)=>line('2026-11',i%3?'QR SALE':'SELF TRANSFER',5000+i,i%3?'sale':'own_transfer'))
const odd=Array.from({length:30},(_,i)=>line('2026-11','ZZQX KWPV '+i,9000+i,'sale',i%2?'corrected':'checked'))
let sp=split([...old,...same]);assert.equal(sp.kind,'real')
assert.equal(monitor(sp.current,sp.ref,sp.kind,sp.label).overall,'GREEN')
sp=split([...old,...odd])
const r=monitor(sp.current,sp.ref,sp.kind,sp.label)
assert.equal(r.overall,'RED')
assert.equal(r.checks.find(c=>c.name==='Lines you corrected').status,'RED')
assert.equal(split(same).kind,'test')
assert(reference().lines.length>=55)
console.log('Passed · reason codes match the checklist, decision record verifies and detects edits, PSI drift and correction checks')
