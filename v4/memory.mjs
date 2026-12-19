// Encrypted, origin-local vault. No customer labels or keys in server storage.
const utf=new TextEncoder(),decode=new TextDecoder()
const random=n=>crypto.getRandomValues(new Uint8Array(n))
export async function unlock(id,password,store=localStorage){
 if(!/^[a-z0-9_-]{2,32}$/i.test(id)||password.length<10)throw Error('Use a private workspace alias and at least 10 password characters.')
 const name='cjp-v4-'+id
 const raw=store.getItem(name)
 const data=raw?JSON.parse(raw):{salt:[...random(16)]}
 const base=await crypto.subtle.importKey('raw',utf.encode(password),'PBKDF2',false,['deriveKey'])
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(data.salt),iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 const cipher=iv=>({name:'AES-GCM',iv,additionalData:utf.encode(id)})
 let entries=raw?JSON.parse(decode.decode(await crypto.subtle.decrypt(cipher(new Uint8Array(data.iv)),key,new Uint8Array(data.bytes)))):[]
 let previous=raw,closed=false
 return {
  list:business=>closed?[]:structuredClone(entries.filter(r=>r.business===business)),
  async write(next){
   const iv=random(12),bytes=await crypto.subtle.encrypt(cipher(iv),key,utf.encode(JSON.stringify(next)))
   if(closed||store.getItem(name)!==previous)throw Error('Reopen workspace before changing it.')
   const value=JSON.stringify({salt:data.salt,iv:[...iv],bytes:[...new Uint8Array(bytes)]})
   store.setItem(name,value);previous=value;entries=next
  },
  async save(entry){
   if(!entry.verified||!entry.consent||!entry.alias)throw Error('Verified consent required')
   await this.write([...entries.filter(r=>r.id!==entry.id),structuredClone(entry)])
  },
  async remove(id){await this.write(entries.filter(r=>r.id!==id))},
  revoke(){closed=true;entries=[];store.removeItem(name)},
  lock(){closed=true;entries=[]}
 }
}
