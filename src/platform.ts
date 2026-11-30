import { createClient } from '@supabase/supabase-js';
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
  const invite=invitesClient.getPendingCode();
  if(invite)sessionStorage.setItem('culto-invite',invite);
  const {error}=await supabase().auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});
  if(error)throw error;
 },
 async signInWithEmail(email:string){
  const invite=invitesClient.getPendingCode();
  if(invite)sessionStorage.setItem('culto-invite',invite);
  const {error}=await supabase().auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:location.origin+location.pathname,shouldCreateUser:true}});
  if(error)throw error;
 },
 async signOut(){const {error}=await supabase().auth.signOut();if(error)throw error;}
};
async function call(method:string,url:string,body?:any){
 const {data:{session}}=await supabase().auth.getSession();
 if(!session?.access_token)throw Error('Entre na sua conta.');
 const res=await fetch('/api/index?route='+encodeURIComponent(url.replace(/^\/api\//,'')),{method,headers:{Authorization:'Bearer '+session.access_token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Object.assign(Error(data.error||data.message||'Falha de comunicação'),{status:res.status});
 return {data};
}
export const api={
 get:(u:string)=>call('GET',u),post:(u:string,b:any)=>call('POST',u,b),
 put:(u:string,b:any)=>call('PUT',u,b),delete:(u:string)=>call('DELETE',u)
};
export const invitesClient={
 getPendingCode:()=>new URLSearchParams(location.search).get('invite')||sessionStorage.getItem('culto-invite'),
 clearPendingCode:()=>{sessionStorage.removeItem('culto-invite');let url=new URL(location.href);url.searchParams.delete('invite');history.replaceState({},'',url.pathname+url.search+url.hash);}
};
