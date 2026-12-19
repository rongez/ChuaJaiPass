const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const width of [375,1280]){
  const page=await browser.newPage({viewport:{width,height:850}})
  const requests=[]
  page.on('request',r=>{if(r.method()==='POST')requests.push(r.postData())})
  page.on('pageerror',e=>console.error(e.message))
  page.setDefaultTimeout(6000)
  await page.goto('http://127.0.0.1:4173/lab/index.html')
  await page.check('#consent')
  if(width===375){
   await page.setInputFiles('#file','../tests/fixtures/protected.pdf')
   await page.fill('#password','wrong')
   await page.click('#run')
   await page.waitForFunction(()=>document.querySelector('#error').textContent.includes('incorrect'))
   await page.fill('#password','market123')
   await page.click('#run')
  }else{
   await page.setInputFiles('#file','../tests/fixtures/market.pdf')
   await page.click('#run')
  }
  await page.waitForFunction(()=>!document.querySelector('#report').hidden||document.querySelector('#error').textContent.length>20)
  if(!await page.isVisible('#report'))throw Error(await page.innerText('#error'))
  console.log(width,await page.innerText('#overview'),await page.innerText('#quality'))
  assert.equal(await page.locator('article').count(),24)
  assert.match(await page.innerText('#overview'),/87,600/)
  await page.check('#checked')
  assert.match(await page.innerText('#terms'),/3,135/)
  await page.click('#ledger summary')
  await page.selectOption('article select','6')
  assert.match(await page.innerText('#overview'),/71,600/)
  assert.equal(await page.isChecked('#checked'),false)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.waitForFunction(()=>document.querySelectorAll('#notes p').length===5&&!document.querySelector('#guides').disabled,null,{timeout:160000})
  console.log(await page.innerText('#notes'))
  assert.deepEqual(requests,[0,1,2,3,4].map(id=>JSON.stringify({id})))
  await page.close()
 }
 }finally{await browser.close()}
})()
