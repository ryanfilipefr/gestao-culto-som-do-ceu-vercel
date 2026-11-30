export const ROLES: [string,string,string?][] = [
 ['gest','Gestão do culto'],['lidvol','Líder dos voluntários'],['abert','Boas-vindas e oração'],
 ['louv','Louvor (ministros)'],['inter','Intercessão e ofertas'],['kidsr','Ministério Kids','kids'],
 ['multi','Multimídia / telão'],['trans','Transmissão'],['som','Som / PA'],['luz','Iluminação'],
 ['danca','Dança','danca'],['rec','Recepção'],['com','Recados / comunicação']
];
type Data=Record<string,any>;
export type Assignment={key:string;roleId:string;name:string;role:string;turn:'m'|'n';phone:string};
export function assignments(c:Data):Assignment[]{
 const result:Assignment[]=[];
 function add(roleId:string,role:string,turn:'m'|'n',name:unknown,phone:unknown){
  const n=String(name||'').trim();if(!n)return;
  const key=n+'|'+roleId+'|'+turn;
  if(!result.some(p=>p.key===key))result.push({key,roleId,name:n,role,turn,phone:String(phone||'')});
 }
 for(const [id,label,condition] of ROLES){
  if(condition&&c[condition]!=='sim')continue;
  for(const turn of ['m','n'] as const)add(id,label,turn,c.escala?.[id]?.[turn],c.telefones?.[id]?.[turn]);
 }
 for(const r of Array.isArray(c.funcoesExtras)?c.funcoesExtras:[]){
  if(!r||!String(r.nome||'').trim()||!String(r.id||'').startsWith('extra-'))continue;
  for(const t of ['m','n'] as const)add(String(r.id),String(r.nome).trim(),t,r[t],t==='m'?r.telM:r.telN);
 }
 return result;
}
export function getAssignment(c:Data,key:string){return assignments(c).find(p=>p.key===key);}
export function effectivePhone(p:Assignment,contacts:unknown){
 const list=Array.isArray(contacts)?contacts:[];
 const c=list.find(x=>x&&String(x.nome||'').trim().toLowerCase()===p.name.toLowerCase());
 let digits=String(p.phone!==''?p.phone:c?.whats||'').replace(/\D/g,'');
 if(digits.length===10||digits.length===11)digits='55'+digits;
 return digits;
}
export function signature(p:Assignment,contacts:unknown){
 return JSON.stringify([p.roleId,p.turn,p.name,p.role,effectivePhone(p,contacts)]);
}
export function expiry(date:string){return new Date(date+'T23:59:59-03:00').toISOString();}
export function response(v:unknown):'sim'|'nao'|''{return v==='sim'||v==='nao'?v:'';}

/** Canonical equality ignores JSON object key order (Postgres JSONB may reorder keys). */
function equal(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 const x=a as Data,y=b as Data;
 const k=Object.keys(x).sort(),j=Object.keys(y).sort();
 return k.length===j.length&&k.every((v,i)=>v===j[i]&&equal(x[v],y[v]));
}
/** Keep draft changes while merging newly arrived confirmations, but never overwrite a real edit conflict. */
export function mergeConfirmationOnly(base:Data,draft:Data,remote:Data):Data|null{
 if(base.data!==draft.data||base.data!==remote.data)return null;
 const ignored=new Set(['avisos','rev','atualizado']);
 for(const k of new Set([...Object.keys(base),...Object.keys(remote)])){
  if(!ignored.has(k)&&!equal(base[k],remote[k]))return null;
 }
 const original=base.avisos||{},local=draft.avisos||{},latest=remote.avisos||{};
 const avisos:Data={...latest};
 for(const k of new Set([...Object.keys(original),...Object.keys(local)])){
  if(equal(original[k],local[k]))continue;
  if(!equal(original[k],latest[k])&&!equal(local[k],latest[k]))return null;
  if(k in local)avisos[k]=local[k];else delete avisos[k];
 }
 return {...draft,avisos,rev:remote.rev,atualizado:remote.atualizado};
}
/** Drop confirmations if their saved assignment has been changed or removed. */
export function reconcileConfirmations(previous:Data,next:Data):Data{
 const old=new Map(assignments(previous).map(p=>[p.key,signature(p,[])]));
 return Object.fromEntries(assignments(next).filter(p=>old.get(p.key)===signature(p,[])&&next.avisos?.[p.key])
  .map(p=>[p.key,next.avisos[p.key]]));
}
