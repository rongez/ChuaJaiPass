const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const width of [375,1280]){
 const page=await browser.newPage({viewport:{width,height:850}})
 page.setDefaultTimeout(3000)
 page.on('pageerror',console.error)
 await page.goto('http://127.0.0.1:4173/index.html')
 const check=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await check()
 await page.check('#agree');await page.click('#load')
 await page.waitForSelector('article');await check()
 const total=()=>page.innerText('#summary')
 assert.match(await total(),/9,340/)
 await page.selectOption('article select','3')
 assert.match(await total(),/8,090/)
 await page.click('article button')
 await page.waitForSelector('#cite:text("Other rule")')
 await page.click('#reset');await page.check('#agree')
 const requests=[]
 page.on('request',r=>requests.push(r.url()))
 await page.setInputFiles('#file','tests/fixtures/sample.csv')
 await page.click('article button')
 assert.match(await page.innerText('#answer'),/Counted/)
 assert.deepEqual(requests,[])
 console.log(width,'passed')
 await page.close()
 }
 }finally{await browser.close()}
})()
