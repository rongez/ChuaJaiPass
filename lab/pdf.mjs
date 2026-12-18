import {getDocument,GlobalWorkerOptions} from './vendor/pdf.min.mjs'
import {parseLines} from './analysis.mjs'
GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href
export async function readPDF(file,password){
 if(file.size>8*1024*1024)throw Error('Choose a PDF under 8 MiB.')
 const task=getDocument({data:new Uint8Array(await file.arrayBuffer()),password,isEvalSupported:false,disableFontFace:true,useWorkerFetch:false,stopAtErrors:true})
 try{
  const pdf=await task.promise, lines=[]
  if(pdf.numPages>30)throw Error('Maximum 30 pages.')
  for(let i=1;i<=pdf.numPages;i++){
   const page=await pdf.getPage(i),groups=[]
   const {items}=await page.getTextContent()
   if(items.length>15000)throw Error('Page too complex.')
   for(const item of items.filter(x=>x.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
    if(!groups.length||Math.abs(groups.at(-1)[0].transform[5]-item.transform[5])>2)groups.push([])
    groups.at(-1).push(item)
   }
   if(!groups.length)throw Error('Empty or scanned page. A text PDF is required.')
   for(const g of groups)lines.push(g.sort((a,b)=>a.transform[4]-b.transform[4]).map(x=>x.str.trim()).join(' '))
  }
  return parseLines(lines)
 }catch(e){
  if(e.name==='PasswordException')throw Error('Password required or incorrect. Re-enter it and try again.')
  if(e.constructor===Error)throw e
  throw Error('Could not extract this PDF. Check the file and format.')
 }finally{await task.destroy()}
}
