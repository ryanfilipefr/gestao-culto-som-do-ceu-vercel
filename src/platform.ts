import { createClient } from '@supabase/supabase-js';
import { pendingInvite, stashInviteForRedirect, clearInvite } from './invites';
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const client=url&&key?createClient(url,key,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}}):null;
const supabase=()=>{if(!client)throw Error('Configure o banco e a autenticação Supabase na Vercel.');return client;};
export const auth={
 async getUser(){
  if(!client)return null;
  const {data:{user}}=await client.auth.getUser();
  return user?{userId:user.id,email:user.email,name:user.user_metadata?.full_name||user.email}:null;
 },
 async signInWithRedirect(){
  const configured = supabase();
  stashInviteForRedirect(location.href, sessionStorage);
  const {error}=await configured.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});
  if(error)throw error;
 },
 async signOut(){const {error}=await supabase().auth.signOut();if(error)throw error;}
};
function workspaceUrl(id: string|null){
 const current=new URL(location.href);
 if(id)current.searchParams.set('workspace',id);
 else current.searchParams.delete('workspace');
 return current.pathname+current.search+current.hash;
}
export const workspaceSelection={
 get:()=>new URL(location.href).searchParams.get('workspace'),
 remember:(id:string|null)=>history.replaceState(null,'',workspaceUrl(id)),
 switchTo:(id:string|null)=>location.assign(workspaceUrl(id)),
};
async function call(method:string,url:string,body?:any){
 const {data:{session}}=await supabase().auth.getSession();
 if(!session?.access_token)throw Error('Entre com o Google.');
 const endpoint=new URL(url,location.origin);
 const workspace=workspaceSelection.get();
 if(workspace!==null&&endpoint.pathname!=='/api/team/join')endpoint.searchParams.set('workspace',workspace);
 const res=await fetch(endpoint,{method,headers:{Authorization:'Bearer '+session.access_token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(data.error||data.message||'Falha de comunicação');
 return {data};
}
export const api={
 get:(u:string)=>call('GET',u),post:(u:string,b:any)=>call('POST',u,b),
 put:(u:string,b:any)=>call('PUT',u,b),delete:(u:string)=>call('DELETE',u)
};
export const invitesClient={
 getPendingCode:()=>pendingInvite(location.href, sessionStorage),
 clearPendingCode:()=>{const cleaned=clearInvite(location.href,sessionStorage);history.replaceState({},'',cleaned);}
};

export async function getWorkspaceState(){
 const cultos:Array<Record<string, any>>=[];
 let config:Record<string, any>|undefined;
 let after:string|null=null;
 do{
  const response=await api.get('/api/state'+(after?'?after='+encodeURIComponent(after):''));
  if(!Array.isArray(response.data.cultos))throw new Error('Não foi possível carregar a lista de cultos.');
  if(!after)config=response.data.config;
  cultos.push(...response.data.cultos);
  const next:unknown=response.data.nextCursor;
  if(next!=null&&(typeof next!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(next)||(after!==null&&next<=after)))
   throw new Error('A lista de cultos veio incompleta. Tente atualizar.');
  after=next??null;
 }while(after);
 if(!config)throw new Error('Não foi possível carregar a configuração deste espaço.');
 return {cultos,config};
}
