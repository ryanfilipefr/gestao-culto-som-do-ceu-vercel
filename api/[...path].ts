import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

type Json = Record<string, any>;
const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const db = url && secret ? createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}}) : null;
const auth = url && anon ? createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}}) : null;
const fail = (res:VercelResponse,status:number,message:string)=>res.status(status).json({error:message});
const emailKey=(v:unknown)=>String(v||'').trim().toLowerCase();
const validSunday=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').getUTCDay()===0;
const sizeOk=(v:unknown,max=120000)=>JSON.stringify(v??{}).length<=max;
const ORIENTACOES={
 abert:'DIREÇÃO PARA A ABERTURA DO CULTO: chegue 20 minutos antes; ore com a equipe, confira o microfone, acolha os visitantes, compartilhe um versículo breve e faça a oração de abertura.',
 inter:'DIREÇÃO PARA INTERCESSÃO E OFERTAS: chegue 20 minutos antes; alinhe com a banda, conduza a oração de intercessão, explique a generosidade e ore por dízimos e ofertas.'
};
const CULTO_KEYS=['tipo','serie','titulo','pregador','ceia','kids','danca','preM','preN','obs','escala','telefones','funcoesExtras','musicas','duracoes','feito','letras','avisos','semana'];
function blank(date:string):Json{return {
 id:date,data:date,rev:1,atualizado:new Date().toISOString(),tipo:'',serie:'',titulo:'',pregador:'',
 ceia:'',kids:'',danca:'',preM:'',preN:'',obs:'',escala:{},telefones:{},funcoesExtras:[],
 musicas:{},duracoes:{},feito:{},letras:{},avisos:{},semana:{}
};}
const WORKSPACE_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZE=100;
// Limit JSON bytes as well as rows so future pages stay below serverless response limits.
const PAGE_DOC_BYTES=2_000_000;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
function validDate(value:string){
 if(!DATE.test(value))return false;
 const day=new Date(value+'T12:00:00Z');
 return !Number.isNaN(day.getTime())&&day.toISOString().slice(0,10)===value;
}
type Membership={workspace_id:string; role:string; joined_at:string; workspaces:{name:string}|null};
async function membershipsFor(uid:string,email:string,name:string){
 if(!db)throw new Error('Banco indisponível');
 const members:Membership[]=[];
 let after='';
 while(true){
  let query=db.from('memberships').select('workspace_id,role,joined_at,workspaces(name)')
   .eq('user_id',uid).order('workspace_id',{ascending:true}).limit(PAGE_SIZE);
  if(after)query=query.gt('workspace_id',after);
  const {data,error}=await query.returns<Membership[]>();
  if(error)throw error;
  if(!data?.length)break;
  members.push(...data);
  if(data.length<PAGE_SIZE)break;
  after=data[data.length-1].workspace_id;
 }
 if(!members.some(m=>m.workspace_id===uid)){
  const privateName='Meu espaço privado';
  const {error:workspaceError}=await db.from('workspaces').upsert(
   {id:uid,owner_id:uid,name:privateName},{onConflict:'id',ignoreDuplicates:true});
  if(workspaceError)throw workspaceError;
  const {error:configError}=await db.from('configs').upsert(
   {workspace_id:uid,revision:1,document:{id:'main',rev:1,contatos:[],orientacoes:ORIENTACOES}},
   {onConflict:'workspace_id',ignoreDuplicates:true});
  if(configError)throw configError;
  const {error:memberError}=await db.from('memberships').upsert(
   {workspace_id:uid,user_id:uid,role:'owner',email,name},
   {onConflict:'workspace_id,user_id',ignoreDuplicates:true});
  if(memberError)throw memberError;
  // Read the persisted role: a concurrent request may have inserted this row.
  const {data,error}=await db.from('memberships').select('workspace_id,role,joined_at,workspaces(name)')
   .eq('user_id',uid).eq('workspace_id',uid).single().returns<Membership>();
  if(error)throw error;
  members.push(data);
 }
 return members.sort((a,b)=> b.joined_at.localeCompare(a.joined_at) || a.workspace_id.localeCompare(b.workspace_id));
}
export default async function handler(req:VercelRequest,res:VercelResponse){
 res.setHeader('Cache-Control','private,no-store');
 if(!db||!auth)return fail(res,503,'Banco e autenticação pendentes de configuração no painel da Vercel.');
 try{
  const requestUrl=new URL(req.url||'/', 'http://localhost');
  const route=requestUrl.pathname.replace(/^\/api\/?/,'').replace(/^index\/?/,'');
  if(route==='_healthcheck'&&req.method==='GET')return res.json({status:'ok'});
  const bearer=String(req.headers.authorization||'').match(/^Bearer (.+)$/);
  if(!bearer)return fail(res,401,'Entre com o Google para continuar.');
  const {data:{user},error:tokenError}=await auth.auth.getUser(bearer[1]);
  if(tokenError||!user?.id||!user.email)return fail(res,401,'Sessão inválida ou expirada.');
  const name=String(user.user_metadata?.full_name||user.user_metadata?.name||user.email);
  const chosen=requestUrl.searchParams.get('workspace');
  if(chosen!==null&&!WORKSPACE_ID.test(chosen))return fail(res,400,'Espaço inválido.');
  const members=await membershipsFor(user.id,user.email,name);
  const member=chosen
   ?members.find(m=>m.workspace_id===chosen.toLowerCase())
   :members.find(m=>m.workspace_id!==user.id)||members[0];
  if(!member)return fail(res,403,'Você não tem acesso a este espaço.');
  const wid=member.workspace_id;
  const admin=member.role==='owner'||member.role==='admin';
  const method=req.method,body=(req.body||{}) as Json;
  if(route==='me'&&method==='GET'){
   const workspaceOf=(m:Membership)=>({id:m.workspace_id,isPersonal:m.workspace_id===user.id,
    name:m.workspaces?.name||'Espaço compartilhado'});
   return res.json({user:{userId:user.id,email:user.email,name},role:{role:member.role},
    workspace:wid===user.id?'pessoal':'equipe',activeWorkspace:workspaceOf(member),workspaces:members.map(workspaceOf)});
  }
  if(route==='setup'&&method==='POST')return res.json({ok:true});
  if(route==='state'&&method==='GET'){
   const after=requestUrl.searchParams.get('after');
   if(after!==null&&!validDate(after))return fail(res,400,'Data de consulta inválida.');
   let query=db.from('cultos').select('date,document').eq('workspace_id',wid)
    .order('date',{ascending:true}).limit(PAGE_SIZE);
   if(after)query=query.gt('date',after);
   const [cultos,config]=await Promise.all([
    query,
    after?null:db.from('configs').select('document').eq('workspace_id',wid).maybeSingle()
   ]);
   if(cultos.error)throw cultos.error;if(config?.error)throw config.error;
   const rows=cultos.data||[];
   let payloadBytes=0;
   let count=0;
   for(const row of rows){
    const bytes=Buffer.byteLength(JSON.stringify(row.document),'utf8');
    if(count&&payloadBytes+bytes>PAGE_DOC_BYTES)break;
    payloadBytes+=bytes;
    count++;
   }
   return res.json({cultos:rows.slice(0,count).map(x=>x.document),
    nextCursor:count>0&&(count<rows.length||rows.length===PAGE_SIZE)?rows[count-1].date:null,
    ...(after?{}:{config:config?.data?.document||{id:'main',rev:1,contatos:[],orientacoes:ORIENTACOES}})});
  }
  if(route==='cultos'&&method==='POST'){
   const date=String(body.data||'');
   if(!validSunday(date))return fail(res,400,'Informe uma data de domingo válida.');
   if(!sizeOk(body))return fail(res,400,'Conteúdo muito grande.');
   const doc=blank(date);
   const {error:insertError}=await db.from('cultos').insert({workspace_id:wid,date,revision:1,document:doc});
   if(insertError?.code==='23505')return fail(res,409,'Já existe culto neste domingo.');
   if(insertError)throw insertError;
   return res.status(201).json(doc);
  }
  const dateRoute=route.match(/^cultos\/(\d{4}-\d{2}-\d{2})$/);
  if(dateRoute&&(method==='PUT'||method==='DELETE')){
   const date=dateRoute[1];if(!validSunday(date))return fail(res,400,'Data inválida.');
   const {data:previous,error:lookupError}=await db.from('cultos')
    .select('document,revision').eq('workspace_id',wid).eq('date',date).maybeSingle();
   if(lookupError)throw lookupError;
   if(!previous)return fail(res,404,'Culto não encontrado.');
   if(method==='DELETE'){
    if(!admin)return fail(res,403,'Somente administradores podem excluir cultos.');
    const {data:deleted,error:deleteError}=await db.from('cultos').delete().eq('workspace_id',wid)
     .eq('date',date).eq('revision',previous.revision).select('date');
    if(deleteError)throw deleteError;
    if(!deleted?.length)return fail(res,409,'Outra pessoa modificou este culto. Recarregue.');
    return res.json({deleted:true});
   }
   if(!sizeOk(body))return fail(res,400,'Culto muito grande.');
   if(Number(body.rev)!==Number(previous.revision))return fail(res,409,'O culto foi alterado por outra pessoa. Recarregue.');
   const fields=Object.fromEntries(CULTO_KEYS.filter(k=>k in body).map(k=>[k,body[k]]));
   const doc={...previous.document,...fields,id:date,data:date,rev:previous.revision+1,atualizado:new Date().toISOString()};
   const {data:updated,error:updateError}=await db.from('cultos')
    .update({document:doc,revision:doc.rev}).eq('workspace_id',wid).eq('date',date)
    .eq('revision',previous.revision).select('date');
   if(updateError)throw updateError;if(!updated?.length)return fail(res,409,'Conflito de edição. Recarregue.');
   return res.json(doc);
  }
  if(route==='config'&&method==='PUT'){
   if(!admin)return fail(res,403,'Somente administradores podem editar contatos.');
   if(!sizeOk(body,160000))return fail(res,400,'Configuração muito grande.');
   const {data:previous,error:readError}=await db.from('configs').select('revision,document')
    .eq('workspace_id',wid).single();
   if(readError)throw readError;
   if(Number(body.rev)!==Number(previous.revision))return fail(res,409,'Contatos foram modificados. Recarregue.');
   const contatos=Array.isArray(body.contatos)
    ?body.contatos.slice(0,300).map((x:Json)=>({nome:String(x.nome||'').trim().slice(0,140),
      whats:String(x.whats||'').trim().slice(0,45),email:String(x.email||'').trim().slice(0,180)})).filter((x:Json)=>x.nome)
    :previous.document.contatos;
   const orientacoes={abert:String(body.orientacoes?.abert||ORIENTACOES.abert).slice(0,14000),
     inter:String(body.orientacoes?.inter||ORIENTACOES.inter).slice(0,14000)};
   const doc={id:'main',rev:previous.revision+1,contatos,orientacoes};
   const {data:updated,error:updateError}=await db.from('configs').update({revision:doc.rev,document:doc})
    .eq('workspace_id',wid).eq('revision',previous.revision).select('workspace_id');
   if(updateError)throw updateError;if(!updated?.length)return fail(res,409,'Conflito de edição. Recarregue.');
   return res.json(doc);
  }
  if(route==='team'&&method==='GET'){
   if(!admin)return fail(res,403,'Acesso negado.');
   const {data,error:readError}=await db.from('memberships').select('user_id,role,email,name').eq('workspace_id',wid);
   if(readError)throw readError;
   return res.json({members:(data||[]).map(m=>({userId:m.user_id,role:m.role,email:m.email,name:m.name}))});
  }
  if(route==='team/invite'&&method==='POST'){
   if(!admin)return fail(res,403,'Acesso negado.');
   const inviteEmail=emailKey(body.email),role=String(body.role||'staff');
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail)||!['admin','staff'].includes(role))
     return fail(res,400,'E-mail ou permissão inválidos.');
   const token=randomUUID()+randomUUID().replace(/-/g,'');
   const {error:insertError}=await db.from('invitations').insert({
    token,workspace_id:wid,email:inviteEmail,role,created_by:user.id,
    expires_at:new Date(Date.now()+7*86400000).toISOString()});
   if(insertError)throw insertError;
   const host=String(req.headers.host||'').replace(/[^a-z0-9.:-]/gi,'');
   return res.json({emailed:false,joinUrl:'https://'+host+'/?invite='+encodeURIComponent(token)});
  }
  if(route==='team/join'&&method==='POST'){
   const token=String(body.code||'');
   if(!/^[0-9a-f-]{36}[0-9a-f]{32}$/i.test(token))return fail(res,400,'Convite inválido.');
   const {data:invitation,error:readError}=await db.from('invitations').select('*').eq('token',token).maybeSingle();
   if(readError)throw readError;
   if(!invitation||Date.parse(invitation.expires_at)<Date.now()||
       emailKey(invitation.email)!==emailKey(user.email))
    return fail(res,400,'Convite expirado ou destinado a outro e-mail.');
   const {error:joinError}=await db.from('memberships').upsert({
    workspace_id:invitation.workspace_id,user_id:user.id,role:invitation.role,
    email:user.email,name,joined_at:new Date().toISOString()
   },{onConflict:'workspace_id,user_id',ignoreDuplicates:true});
   if(joinError)throw joinError;
   const {data:joined,error:joinedError}=await db.from('memberships').select('role')
    .eq('workspace_id',invitation.workspace_id).eq('user_id',user.id).single();
   if(joinedError)throw joinedError;
   await db.from('invitations').delete().eq('token',token);
   return res.json({role:{role:joined.role},workspaceId:invitation.workspace_id});
  }
  if(route==='ask'&&method==='POST'){
   const date=String(body.data||''),q=String(body.pergunta||'').trim().slice(0,400);
   if(!q)return fail(res,400,'Escreva uma pergunta.');
   const {data:rec,error:readError}=await db.from('cultos').select('document')
    .eq('workspace_id',wid).eq('date',date).maybeSingle();
   if(readError)throw readError;if(!rec)return fail(res,404,'Culto não encontrado.');
   const c=rec.document;
   return res.json({resposta:'Resumo disponível (IA externa ainda não integrada):\n'
    +'Tema: '+(c.titulo||'A definir')+'\nPregador: '+(c.pregador||'A definir')
    +'\nManhã: '+(c.preM||'A definir')+'; noite: '+(c.preN||'A definir')
    +'\nEquipe: '+JSON.stringify(c.escala||{}).slice(0,2500)
    +'\nMúsicas: '+Object.values(c.musicas||{}).flat().filter(Boolean).join(', ')});
  }
  if(route==='access/request'&&method==='POST')return res.json({requested:false,alreadyMember:true});
  return fail(res,404,'Rota desconhecida.');
 }catch(e){
  console.error('Erro no backend:',e instanceof Error?e.message:e);
  return fail(res,500,'Erro interno. Consulte logs da Vercel.');
 }
}