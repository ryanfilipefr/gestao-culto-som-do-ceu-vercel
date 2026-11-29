import {useEffect,useState} from 'react';
import {CalendarDays,CheckCircle2,AlertTriangle,Music2} from 'lucide-react';
type Details={name:string;role:string;turn:'m'|'n';date:string;status:'sim'|'nao'|'';respondedAt:string|null;expiresAt:string};
async function request(token:string,action:'lookup'|'respond',response?:'sim'|'nao'){
 const r=await fetch('/api/index?route=confirmation%2Fpublic',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,action,response})
 });
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(data.error||'Não foi possível acessar o link. Tente novamente.');
 return data as Details;
}
export default function ConfirmationPage(){
 const token=location.hash.replace(/^#confirmar=/,'');
 const [details,setDetails]=useState<Details|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{
  document.title='Confirmação de presença | Gestão de Culto';
  const robots=document.createElement('meta');robots.name='robots';robots.content='noindex,nofollow';document.head.append(robots);
  const referrer=document.createElement('meta');referrer.name='referrer';referrer.content='no-referrer';document.head.append(referrer);
  let active=true;
  if(!/^[0-9a-f]{64}$/.test(token)){setError('Link inválido. Peça outro ao responsável.');setLoading(false);}
  else request(token,'lookup').then(d=>{if(active)setDetails(d);}).catch(e=>{if(active)setError(e.message);})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;robots.remove();referrer.remove();};
 },[token]);
 async function respond(value:'sim'|'nao'){
  if(busy||!details)return;
  setBusy(true);setError('');
  try{setDetails(await request(token,'respond',value));}
  catch(e){setError(String((e as Error).message||e));}
  finally{setBusy(false);}
 }
 const date=details?new Date(details.date+'T12:00:00-03:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric',timeZone:'America/Bahia'}):'';
 return <main className="volunteer-confirmation">
  <section className="volunteer-card">
   <div className="brand-mark"><Music2 size={27}/></div>
   <p className="eyebrow">ESCOLA DE VOLUNTÁRIOS · SOM DO CÉU</p>
   <h1>Confirmação de presença</h1>
   {loading?<p role="status">Consultando sua escala…</p>:details?<>
    <p>Olá, <strong>{details.name}</strong>! Você foi escalado para:</p>
    <div className="volunteer-info"><CalendarDays size={23}/><div><strong>{details.role}</strong><span>{date} · {details.turn==='m'?'Manhã':'Noite'}</span></div></div>
    {details.status&&<div role="status" className={'volunteer-result '+(details.status==='sim'?'confirmed':'declined')}>
     <CheckCircle2 size={23}/><div><strong>{details.status==='sim'?'Presença confirmada!':'Ausência registrada'}</strong><span>A equipe já pode visualizar sua resposta.</span></div>
    </div>}
    <p>{details.status?'Você pode alterar sua resposta até o fim do domingo.':'Você poderá servir neste culto?'}</p>
    <div className="volunteer-buttons">
     <button className="primary" disabled={busy||details.status==='sim'} onClick={()=>void respond('sim')}>Confirmar presença</button>
     <button className="secondary" disabled={busy||details.status==='nao'} onClick={()=>void respond('nao')}>Não poderei servir</button>
    </div>
    <small>Este link é pessoal. Não precisa fazer login. Não encaminhe para outras pessoas.</small>
   </>:null}
   {error&&<div className="error" role="alert"><AlertTriangle size={17}/>{error}</div>}
   <a className="text-link" href="/privacy.html">Privacidade</a>
  </section>
 </main>;
}
