// Rows from lab/pdf.mjs readPDF() → contract shape. Krungsri rows carry a bank channel;
// generic text rows get one from the PDF parser's first label (0 sale → QR, 2 refund → REV).
import {mask} from '../contract.mjs'
export function fromPdfRows(rows){
 return rows.map(r=>({...r,time:r.time?r.time.slice(0,5):'',masked:mask(r.masked),
  channel:r.bank?(r.channel||'UNKNOWN'):r.initial===0?'QR':r.initial===2?'REV':'UNKNOWN',source:'pdf'}))
}
