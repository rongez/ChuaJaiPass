// Cash flow charts for the seller view: two donuts (money in, money out) and a weekly Buy vs Sell bar chart.
// Plain SVG built with DOM calls (no innerHTML). Colours are CSS variables in pass/style.css, one per group,
// so a group keeps its colour in every chart.
import {breakdown,weekly,byCategory} from '../src/domain/cashflow.mjs'
const NS='http://www.w3.org/2000/svg'
const svg=(tag,attrs={},...kids)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);e.append(...kids);return e}
const html=(tag,attrs={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))k==='text'?e.textContent=v:e.setAttribute(k,v);e.append(...kids);return e}
const baht=c=>'฿'+Math.round(c/100).toLocaleString('en-US')
const short=c=>{const b=c/100;return b>=1e6?(b/1e6).toFixed(1)+'M':b>=1e3?(b/1e3).toFixed(b>=1e4?0:1)+'k':String(Math.round(b))}
const pct=v=>(100*v).toFixed(v<.1?1:0)+'%'

function donut(title,groups,total){
 const box=html('figure',{class:'chart donut'})
 const r=70,w=22,c=90,picture=svg('svg',{viewBox:'0 0 180 180',role:'img','aria-label':title+' '+baht(total)})
 let a=-Math.PI/2
 const gap=groups.length>1?0.02:0 // thin surface gap between slices
 for(const g of groups){
  const sweep=g.share*2*Math.PI
  const a0=a+gap/2,a1=a+Math.max(sweep-gap/2,gap/2+0.001)
  const p=(t,rad)=>(c+rad*Math.cos(t)).toFixed(2)+' '+(c+rad*Math.sin(t)).toFixed(2)
  const large=a1-a0>Math.PI?1:0
  const d=groups.length===1?'M '+p(-Math.PI/2,r)+' A '+r+' '+r+' 0 1 1 '+p(Math.PI*1.5-0.0001,r)+' L '+p(Math.PI*1.5-0.0001,r-w)+' A '+(r-w)+' '+(r-w)+' 0 1 0 '+p(-Math.PI/2,r-w)+' Z'
   :'M '+p(a0,r)+' A '+r+' '+r+' 0 '+large+' 1 '+p(a1,r)+' L '+p(a1,r-w)+' A '+(r-w)+' '+(r-w)+' 0 '+large+' 0 '+p(a0,r-w)+' Z'
  picture.append(svg('path',{d,class:'slice g-'+g.key,tabindex:0},svg('title',{},g.name+' · '+baht(g.cents)+' · '+pct(g.share))))
  a+=sweep
 }
 picture.append(svg('text',{x:c,y:c-4,'text-anchor':'middle',class:'big'},total?short(total):'0'),svg('text',{x:c,y:c+14,'text-anchor':'middle',class:'small'},'THB'))
 const legend=html('ul',{class:'legend'})
 for(const g of groups)legend.append(html('li',{},html('i',{class:'g-'+g.key}),html('span',{text:g.name}),html('b',{text:baht(g.cents)}),html('small',{text:pct(g.share)})))
 if(!groups.length)legend.append(html('li',{text:'No entries'}))
 box.append(html('figcaption',{text:title}),html('div',{class:'donutBody'},picture,legend))
 return box
}

function bars(weeks){
 const box=html('figure',{class:'chart bars'})
 const H=220,top=12,bottom=34,left=44,W=960,step=(W-left-8)/Math.max(weeks.length,1)
 const max=Math.max(1,...weeks.flatMap(w=>[w.sell,w.buy]))
 const nice=(v=>{const m=10**Math.floor(Math.log10(v));return [1,2,2.5,5,10].map(x=>x*m).find(x=>x>=v)})(max/4)*4
 const y=v=>top+(H-top-bottom)*(1-v/nice)
 const picture=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Weekly sell and buy'})
 picture.style.minWidth=Math.max(320,weeks.length*30)+'px'
 for(let i=0;i<=4;i++){
  const v=nice*i/4
  picture.append(svg('line',{x1:left,x2:W-4,y1:y(v),y2:y(v),class:i?'grid':'axis'}),svg('text',{x:left-6,y:y(v)+4,'text-anchor':'end',class:'small'},short(v)))
 }
 const bw=Math.min(26,(step-8)/2),every=Math.ceil(weeks.length/12)
 const bar=(x,v,cls,tip)=>{
  if(!v)return
  const h=Math.max(y(0)-y(v),2),r=Math.min(4,bw/2,h),x1=x+bw,y0=y(0),yt=y0-h
  picture.append(svg('path',{class:'bar '+cls,tabindex:0,d:`M${x} ${y0}V${yt+r}Q${x} ${yt} ${x+r} ${yt}H${x1-r}Q${x1} ${yt} ${x1} ${yt+r}V${y0}Z`},svg('title',{},tip)))
 }
 weeks.forEach((w,i)=>{
  const x=left+i*step+(step-2*bw-2)/2,label=w.week.slice(8,10)+'/'+w.week.slice(5,7)
  bar(x,w.sell,'g-sale','Week of '+w.week+' · Sell '+baht(w.sell))
  bar(x+bw+2,w.buy,'g-stock','Week of '+w.week+' · Buy '+baht(w.buy))
  if(i%every===0)picture.append(svg('text',{x:left+i*step+step/2,y:H-bottom+16,'text-anchor':'middle',class:'small'},label))
 })
 picture.append(svg('text',{x:left,y:H-4,class:'small'},'Week starting (day/month) · THB'))
 const legend=html('ul',{class:'legend inline'},
  html('li',{},html('i',{class:'g-sale'}),html('span',{text:'Sell (money in counted as sales)'})),
  html('li',{},html('i',{class:'g-stock'}),html('span',{text:'Buy (money out for stock)'})))
 const table=html('table',{},html('tr',{},html('th',{text:'Week starting'}),html('th',{text:'Sell'}),html('th',{text:'Buy'}),html('th',{text:'Sell − Buy'})))
 for(const w of weeks)table.append(html('tr',{},html('td',{text:w.week}),html('td',{text:baht(w.sell)}),html('td',{text:baht(w.buy)}),html('td',{text:baht(w.sell-w.buy)})))
 box.append(html('figcaption',{text:'Weekly Buy vs Sell'}),legend,html('div',{class:'scroll'},picture),html('details',{},html('summary',{text:'Show as table'}),table))
 return box
}

// One bar per category, sorted by value; one hue per direction. Names and amounts are always shown as text.
function categoryList(title,items,cls){
 const box=html('figure',{class:'chart list'})
 const max=Math.max(1,...items.map(x=>x.cents))
 const list=html('ul',{class:'meters'})
 for(const x of items){
  const fill=html('span',{class:'fill '+cls})
  fill.style.width=Math.max(1,100*x.cents/max).toFixed(1)+'%' // CSSOM, not a style attribute: the page's CSP blocks those
  const bar=html('span',{class:'meter'},fill)
  list.append(html('li',{},html('span',{text:x.name}),bar,html('b',{text:baht(x.cents)}),html('small',{text:pct(x.share)})))
 }
 if(!items.length)list.append(html('li',{text:'No entries'}))
 box.append(html('figcaption',{text:title}),list)
 return box
}

// Draws the cash flow charts into `target`.
export function drawCashflow(target,rows){
 const b=breakdown(rows),c=byCategory(rows)
 target.replaceChildren(
  html('div',{class:'donuts'},donut('Where money came from',b.in,b.totalIn),donut('Where money went',b.out,b.totalOut)),
  html('div',{class:'donuts'},categoryList('Money in by category',c.in,'g-sale'),categoryList('Money out by category',c.out,'g-stock')),
  bars(weekly(rows)))
}
