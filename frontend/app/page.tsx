'use client'
import {useEffect,useState} from 'react'

type Wallet={id:string,name:string,balance_minor:string,opening_minor:string}
type Entry={id:string,revision:number,kind:string,notes:string,amount_minor:string,category:string|null,wallet_id:string,destination_wallet_id:string|null,effective_date:string,postings:Record<string,string>}
type Data={wallets:Wallet[],transactions:Entry[],expenses:string[],incomes:string[]}
const php=(v:bigint)=> (v<0n?'−':'')+'₱'+((v<0n?-v:v)/100n).toLocaleString('en-US')+'.'+String((v<0n?-v:v)%100n).padStart(2,'0')
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Manila'})
const dateText=(s:string,opts:Intl.DateTimeFormatOptions)=>new Date(s+'T12:00Z').toLocaleDateString('en-US',{...opts,timeZone:'UTC'})
const url='/api/v1/'
const icons:Record<string,string>={'Food & Dining':'🍴',Transport:'🚙',Groceries:'🛒',Transfer:'⇄',Salary:'💵',Shopping:'🛍️'}
export default function Page(){
 const [data,set]=useState<Data>(),[id,select]=useState(''),[month,period]=useState(''),[draft,open]=useState<Entry|null>(),[kind,type]=useState('EXPENSE'),[notice,alert]=useState(''),[busy,wait]=useState(false),[key,rekey]=useState(''),[query,search]=useState('')
 async function load(){
   try{const r=await fetch(url+'dashboard',{cache:'no-store'});if(!r.ok)throw Error();set(await r.json());alert('')}
   catch{alert('Cannot refresh the ledger. Check the local API and reload before entering more data.')}
 }
 useEffect(()=>{period(today().slice(0,7));void load()},[])
 if(!data)return <main>{notice||'Loading Trifold…'}</main>
 const {wallets,transactions,expenses,incomes}=data
 const wallet=wallets.find(x=>x.id===id)||wallets[0]
 const shift=(i:number)=>{const d=new Date(month+'-01T00:00Z');d.setUTCMonth(d.getUTCMonth()+i);return d.toISOString().slice(0,7)}
 const value=(t:Entry)=>BigInt(t.postings[wallet.id]||0)
 const balance=(end:string)=>transactions.filter(t=>t.effective_date<end).reduce((a,t)=>a+value(t),BigInt(wallet.opening_minor))
 const rows=transactions.filter(t=>value(t)&&t.effective_date.startsWith(month)).sort((a,b)=>b.effective_date.localeCompare(a.effective_date))
 const shown=rows.filter(t=>[t.category||'Transfer',t.notes].join(' ').toLowerCase().includes(query.toLowerCase()))
 const spend=expenses.map(cat=>({cat,n:rows.filter(t=>t.category===cat).reduce((a,t)=>a-value(t),0n)})).filter(x=>x.n>0n)
 const total=spend.reduce((a,x)=>a+x.n,0n)
 const options=wallets.map(x=><option key={x.id} value={x.id}>{x.name}</option>)
 function edit(t:Entry|null){rekey(crypto.randomUUID());open(t);type(t?.kind||'EXPENSE');alert('')}
 async function write(f:FormData|null){
   if(busy)return
   const headers:Record<string,string>={'Content-Type':'application/json','Idempotency-Key':key}
   if(draft)headers['If-Match']='"'+draft.revision+'"'
   let body
   if(f){
     const [whole,part='']=String(f.get('amount')).split('.')
     body=JSON.stringify({kind,amount_minor:String(BigInt(whole)*100n+BigInt(part.padEnd(2,'0'))),wallet_id:f.get('wallet'),category:f.get('category'),destination_wallet_id:f.get('destination'),notes:f.get('notes'),effective_date:f.get('date')})
   }
   wait(true)
   try{
     const res=await fetch(url+'transactions'+(draft?'/'+draft.id:''),{method:!f?'DELETE':draft?'PATCH':'POST',headers,body})
     if(!res.ok){alert(res.status===422?'Check the amount and select different wallets for a transfer.':'Request rejected. Reload to check the latest revision.');return}
     if(f){select(String(f.get('wallet')));period(String(f.get('date')).slice(0,7))}
     open(undefined);search('');await load()
   }catch{alert('Save unconfirmed. Retry the same request or reload to verify.')}finally{wait(false)}
 }
 return <div className="shell">
 <aside><img src="/trifold.svg" alt="Trifold" width="145"/><small>LOCAL DEMO · PHP</small>
 <button className="action" onClick={()=>edit(null)}>＋ Add transaction</button>
 <h4>Wallets</h4>{wallets.map(x=><button className={wallet.id===x.id?'active':''} key={x.id} onClick={()=>select(x.id)}>{x.name}<b>{php(BigInt(x.balance_minor))}</b></button>)}</aside>
 <main>
 <header><div className="line"><div><select aria-label="Wallet" value={wallet.id} onChange={e=>select(e.target.value)}>{options}</select><h2>{php(BigInt(wallet.balance_minor))}</h2></div><input aria-label="Search" placeholder="Search entries" value={query} onChange={e=>search(e.target.value)}/></div>
 <div className="months">{[-1,0,1].map(i=><button key={i} onClick={()=>period(shift(i))}>{dateText(shift(i)+'-01',{month:'short',year:i?undefined:'numeric'})}</button>)}</div></header>
 <section><div className="line">Opening balance<b>{php(balance(month))}</b></div><div className="line">Ending balance<b>{php(balance(shift(1)))}</b></div><a href="#report">View report</a></section>
 {draft===undefined&&notice&&<p role="alert">{notice}</p>}
 {!shown.length&&<section className="line">No matching transactions</section>}
 {Array.from(new Set(shown.map(t=>t.effective_date))).map(day=>{
 const items=shown.filter(t=>t.effective_date===day)
 return <section key={day}><div className="line"><strong>{day.slice(-2)}</strong><div className="grow">{dateText(day,{weekday:'long'})}<small>{dateText(day,{month:'long',year:'numeric'})}</small></div><b>{php(items.reduce((a,t)=>a+value(t),0n))}</b></div>
 {items.map(t=><button key={t.id} onClick={()=>edit(t)}><i>{icons[t.category||'Transfer']||'•'}</i><span className="grow">{t.category||'Transfer'}<small>{t.notes}</small></span><b className={value(t)<0n?'red':'blue'}>{php(value(t))}</b></button>)}</section>})}
 <small className="demo">Trifold · Sample data only · Manila</small>
 </main>
 <section id="report"><h3>Monthly spending</h3><small>{wallet.name} · {month}</small><h2>{php(total)}</h2>{spend.map(({cat,n})=><div key={cat}><div className="line">{cat}<b>{php(n)}</b></div><progress max="100" value={Number(n*100n/total)}/></div>)}<small>Transfers excluded</small></section>
 <button aria-label="New transaction" className="fab action" onClick={()=>edit(null)}>＋</button>
 {draft!==undefined&&<dialog ref={d=>{if(d&&!d.open)d.showModal()}} onCancel={()=>open(undefined)}>
 <form onSubmit={e=>{e.preventDefault();void write(new FormData(e.currentTarget))}}>
 <div className="line"><button type="button" aria-label="Close" onClick={()=>open(undefined)}>×</button><h3>{draft?'Edit':'Add'} transaction</h3><button className="action" disabled={busy}>Save</button></div>
 <select aria-label="Type" value={kind} onChange={e=>type(e.target.value)}>{['EXPENSE','INCOME','TRANSFER'].map(v=><option key={v}>{v}</option>)}</select>
 <input aria-label="Amount in PHP" inputMode="decimal" name="amount" placeholder="₱0.00" required pattern="[0-9]{1,10}([.][0-9]{1,2})?" defaultValue={draft?(Number(draft.amount_minor)/100).toFixed(2):''}/>
 <label>Wallet<select name="wallet" defaultValue={draft?.wallet_id||wallet.id}>{options}</select></label>
 {kind==='TRANSFER'?<label>Destination<select name="destination" defaultValue={draft?.destination_wallet_id||wallets.find(x=>x.id!==(draft?.wallet_id||wallet.id))?.id}>{options}</select></label>:<label>Category<select key={kind} name="category" defaultValue={draft?.category||''}>{(kind==='EXPENSE'?expenses:incomes).map(c=><option key={c}>{c}</option>)}</select></label>}
 <input aria-label="Date" name="date" type="date" required defaultValue={draft?.effective_date||(today().startsWith(month)?today():month+'-01')}/>
 <input name="notes" aria-label="Note" placeholder="Note" maxLength={200} defaultValue={draft?.notes}/>
 {notice&&<p role="alert">{notice}</p>}
 {draft&&<button type="button" className="red" disabled={busy} onClick={()=>{if(confirm('Void this transaction?'))void write(null)}}>Delete transaction</button>}
 </form></dialog>}
 </div>
}
