// Cost and benefit model for the Project Progress report. Every input is listed with where it comes from.
// ASSUMPTION inputs still need the lender pilot. Usage: node ml/experiments/economics.mjs → docs/experiments/economics.json
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {installment} from '../../src/engine/loan.mjs'
const IN={
 loan:10000,days:120,apr:.25,informalMonthly:.10,        // proposal example; informal rate: Peukngam & Roongsangjun (2025)
 fee:80,checkCost:20,acquire:100,loansPerYear:3,          // proposal, ASSUMPTION
 reviewMinutes:20,wage:300,approval:.60,                  // proposal, ASSUMPTION
 borrowersPerMarket:126,funding:34,                       // proposal, ASSUMPTION
 mlSalary:49375,oncost:.15,                               // Glassdoor, Bangkok ML engineer, median total pay, THB a month, 53 salaries, Dec 2026; on-cost ASSUMPTION
 fieldSalary:25000,marketsPerOfficer:30,                  // ASSUMPTION
 hosting:60000,security:150000,contingency:.15,           // ASSUMPTION, THB a year
 buildHours:400,buildUsd:50,fx:33,                        // low end of Upwork's USD 50-200 an hour; hours and rate ASSUMPTION
 pd:.05,lgd:.60,                                          // ASSUMPTION, for the expected-loss example only
 llmIn:.10,llmOut:.50,tokensIn:30,tokensOut:10,lines:612*3 // USD per million tokens (Claude Haiku 5.5); token counts ASSUMPTION
}
const r=Math.round,I=IN
const pay=installment(I.loan,I.apr/365,I.days),interest=pay*I.days-I.loan,informal=I.loan*I.informalMonthly*4
const margin=I.fee-I.checkCost
// The same informal rate if the vendor also repays every day, so both loans are compared on the same terms.
const daily=installment(I.loan,I.informalMonthly/30,I.days)*I.days-I.loan
const ml=I.mlSalary*12*(1+I.oncost),field=I.fieldSalary*12*(1+I.oncost)
const core=(ml+I.hosting+I.security)*(1+I.contingency),officer=field*(1+I.contingency)
const perMarket=I.borrowersPerMarket*I.loansPerYear*margin
const pipe=JSON.parse(readFileSync(new URL('../../docs/experiments/pipeline.json',import.meta.url))).arms
const over=pipe['Rules only'].loanOverstatedMedian,overModel=pipe['Rules + model, nobody checks'].loanOverstatedMedian
// Our own staff: markets and loans needed at a number of loans per vendor a year; then the same with whole staff members.
const ownStaff=n=>{const markets=Math.ceil(core/(I.borrowersPerMarket*n*margin-officer/I.marketsPerOfficer));return {markets,loans:markets*I.borrowersPerMarket*n,staff:Number((markets/I.marketsPerOfficer).toFixed(1))}}
const minuteValue=m=>m*I.wage/60/I.approval
const build=I.buildHours*I.buildUsd*I.fx
const volumes={conservative:[1000,8000,20000],base:[2000,15000,40000],optimistic:[4000,30000,80000]}
const scenarios=Object.fromEntries(Object.entries(volumes).map(([k,v])=>{
 const yearly=v.map(n=>n*margin-core),total=yearly.reduce((a,b)=>a+b)-build,cost=3*core+build+v.reduce((a,b)=>a+b)*I.checkCost
 return [k,{approvedLoans:v,yearlyResult:yearly.map(r),buildOnce:build,threeYearResult:r(total),roiPercent:r(100*total/cost),
  year3Result:r(yearly[2]),paybackYears:yearly[2]>0?total>=0?'within 3':Number((3-total/yearly[2]).toFixed(1)):null}]}))
const out={generated:new Date().toISOString().slice(0,10),inputs:IN,
 vendor:{interest:r(interest),informal:r(informal),saved:r(informal-interest),informalRepaidDaily:r(daily),savedRepaidDaily:r(daily-interest)},
 lender:{reviewCostPerApproval:r(minuteValue(I.reviewMinutes)),minutesToCoverFee:Number((I.fee*I.approval*60/I.wage).toFixed(1)),
  netIf12MinutesSaved:r(minuteValue(12)-I.fee),contributionAfterFee:r(interest-I.funding-I.fee),
  expectedLossAvoided:{formula:'PD x LGD x (loan overstatement: rules only minus rules+model) x loan',rulesOver:over,modelOver:overModel,baht:r(I.pd*I.lgd*(over-overModel)*I.loan)}},
 platform:{marginPerLoan:margin,coreFixed:r(core),withOneFieldOfficer:r(core+officer),
  marketByMarket:{contributionPerMarket:perMarket,officerCostPerMarket:r(officer/I.marketsPerOfficer),netPerMarket:r(perMarket-officer/I.marketsPerOfficer),
   breakEvenMarkets:Math.ceil(core/(perMarket-officer/I.marketsPerOfficer)),
   threeLoansAYear:ownStaff(3),twoLoansAYear:ownStaff(2),
   fourWholeStaff:{loans:Math.ceil((core+4*officer)/margin),markets:Math.ceil((core+4*officer)/perMarket)},
   // "acquire" (THB 100 per new vendor) is in the proposal but not in the break-even above. This is one market's first year with it.
   firstYearNetPerMarketWithAcquisition:r(perMarket-I.borrowersPerMarket*I.acquire-officer/I.marketsPerOfficer)},
  throughLenderApi:{breakEvenApprovedLoans:Math.ceil(core/margin),breakEvenBorrowers:Math.ceil(core/margin/I.loansPerYear),
   // What the lender keeps from staff time at break-even: the most a connection could cost it each year. The real cost is unknown.
   lenderKeepsAYear:r(Math.ceil(core/margin)*(minuteValue(12)-I.fee))},
  feeSensitivity:Object.fromEntries([60,80,100].map(f=>[f,Math.ceil(core/(f-I.checkCost))])),
  approvalSensitivity:Object.fromEntries([.4,.5,.6,.7].map(a=>[a,Math.ceil(core/(I.fee-I.checkCost*I.approval/a))]))},
 scenarios,hostedLLM:{thbPerApplication:Number(((I.lines*I.tokensIn*I.llmIn+I.lines*I.tokensOut*I.llmOut)/1e6*I.fx).toFixed(2))}}
const dir=new URL('../../docs/experiments/',import.meta.url);mkdirSync(dir,{recursive:true})
writeFileSync(new URL('economics.json',dir),JSON.stringify(out,null,1)+'\n');console.log(JSON.stringify({...out,inputs:undefined},null,1))
