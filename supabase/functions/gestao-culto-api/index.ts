type VercelRequest = {query:Record<string,string>;url:string;method:string;headers:Record<string,string>;body:unknown};
type VercelResponse = {setHeader:(key:string,value:string)=>void;status:(code:number)=>VercelResponse;json:(value:unknown)=>Response};
import { createClient } from 'npm:@supabase/supabase-js@2.57.0';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { getAssignment, signature, expiry, response, reconcileConfirmations } from './assignments.ts';

type Json = Record<string, any>;
const url = Deno.env.get('SUPABASE_URL') || '';
const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const db = url && secret ? createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}}) : null;
const auth = url && anon ? createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}}) : null;
const hash=(v:string)=>createHash('sha256').update(v,'utf8').digest('hex');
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
async function memberFor(uid:string,email:string,name:string){
 if(!db)throw new Error('Banco indisponível');
 const {data:members,error:membershipError}=await db.from('memberships')
  .select('workspace_id,role,joined_at').eq('user_id',uid).order('joined_at',{ascending:false});
 if(membershipError)throw membershipError;
 // Priorizamos espaço compartilhado quando a conta tiver convite, mantendo o pessoal intacto.
 const shared=members?.find(m=>m.workspace_id!==uid);
 if(shared)return shared;
 if(members?.length)return members[0];
 const {error:workspaceError}=await db.from('workspaces').upsert(
  {id:uid,owner_id:uid,name:'Meu espaço privado'},{onConflict:'id',ignoreDuplicates:true});
 if(workspaceError)throw workspaceError;
 const {error:memberError}=await db.from('memberships').upsert(
  {workspace_id:uid,user_id:uid,role:'owner',email,name,joined_at:new Date().toISOString()},
  {onConflict:'workspace_id,user_id',ignoreDuplicates:true});
 if(memberError)throw memberError;
 const {error:configError}=await db.from('configs').upsert(
  {workspace_id:uid,revision:1,document:{id:'main',rev:1,contatos:[],orientacoes:ORIENTACOES}},
  {onConflict:'workspace_id',ignoreDuplicates:true});
 if(configError)throw configError;
 return {workspace_id:uid,role:'owner'};
}
export default async function handler(req:VercelRequest,res:VercelResponse){
 res.setHeader('Cache-Control','private,no-store');
 if(!db||!auth)return fail(res,503,'Banco e autenticação indisponíveis.');
 try{
  const route=typeof req.query.route==='string'?req.query.route:(req.url||'').split('?')[0].replace(/^\/api\/?/,'').replace(/^index\/?/,'');
  if(route==='_healthcheck'&&req.method==='GET'){const {error}=await db.from('configs').select('workspace_id',{head:true,count:'exact'});return error?fail(res,503,'Banco indisponível.'):res.json({status:'ok',database:'ok'});}

  // GET never records a confirmation. Explicit POST action is required.
  if(route==='confirmation/public'&&req.method==='POST'){
   const b=(req.body||{}) as Json,token=String(b.token||'');
   if(!sizeOk(b,4096)||!/^[0-9a-f]{64}$/.test(token))return fail(res,404,'Link inválido ou expirado.');
   const action=b.action,answer=response(b.response);
   if(action!=='lookup'&&action!=='respond')return fail(res,400,'Ação inválida.');
   if(action==='respond'&&!answer)return fail(res,400,'Escolha uma resposta.');
   const tokenHash=hash(token);
   for(let attempt=0;attempt<3;attempt++){
    const {data:link,error:le}=await db.from('confirmation_links').select('*').eq('token_hash',tokenHash).maybeSingle();
    if(le)throw le;
    if(!link||Date.parse(link.expires_at)<=Date.now())return fail(res,410,'Este link expirou ou foi substituído. Peça um novo ao responsável.');
    const [record,config]=await Promise.all([
     db.from('cultos').select('document,revision').eq('workspace_id',link.workspace_id).eq('date',link.cult_date).maybeSingle(),
     db.from('configs').select('document').eq('workspace_id',link.workspace_id).maybeSingle()
    ]);
    if(record.error)throw record.error;if(config.error)throw config.error;
    if(!record.data)return fail(res,410,'Este culto não está disponível.');
    const p=getAssignment(record.data.document,link.assignment_key);
    if(!p||hash(signature(p,config.data?.document?.contatos))!==link.signature)
     return fail(res,410,'Sua escala mudou. Solicite um novo link.');
    const current=record.data.document.avisos?.[p.key]||{};
    const details={name:p.name,role:p.role,turn:p.turn,date:link.cult_date,status:response(current.status),
     respondedAt:current.respondidoEm||null,expiresAt:link.expires_at};
    if(action==='lookup')return res.json(details);
    const {data:result,error:rpcError}=await db.rpc('record_volunteer_confirmation',{
      p_hash:tokenHash,p_expected_revision:record.data.revision,p_response:answer});
    if(rpcError)throw rpcError;
    if(result?.error==='conflict')continue;
    if(!result?.ok)return fail(res,410,'O link não está mais disponível.');
    return res.json({...details,status:answer,respondedAt:result.at});
   }
   return fail(res,409,'O planejamento está sendo atualizado. Tente novamente.');
  }

  const bearer=String(req.headers.authorization||'').match(/^Bearer (.+)$/);
  if(!bearer)return fail(res,401,'Entre na sua conta para continuar.');
  const {data:{user},error:tokenError}=await auth.auth.getUser(bearer[1]);
  if(tokenError||!user?.id||!user.email||!user.email_confirmed_at)return fail(res,401,'Sessão inválida ou expirada.');
  const name=String(user.user_metadata?.full_name||user.user_metadata?.name||user.email);
  const member=await memberFor(user.id,user.email,name);
  const wid=member.workspace_id;
  const admin=member.role==='owner'||member.role==='admin';
  const method=req.method,body=(req.body||{}) as Json;
  if(route==='me'&&method==='GET')return res.json({user:{userId:user.id,email:user.email,name},role:{role:member.role},workspace:wid===user.id?'pessoal':'equipe'});
  if(route==='setup'&&method==='POST')return res.json({ok:true});

  if(route==='confirmations/link'&&method==='POST'){
   const date=String(body.date||''),key=String(body.key||'');
   if(!validSunday(date)||!key||key.length>500||!sizeOk(body,4096))return fail(res,400,'Escala inválida.');
   const expiresAt=expiry(date);
   if(Date.parse(expiresAt)<=Date.now())return fail(res,400,'Não é possível emitir confirmação para um culto encerrado.');
   const [record,config]=await Promise.all([
    db.from('cultos').select('document').eq('workspace_id',wid).eq('date',date).maybeSingle(),
    db.from('configs').select('document').eq('workspace_id',wid).maybeSingle()
   ]);
   if(record.error)throw record.error;if(config.error)throw config.error;
   if(!record.data)return fail(res,404,'Culto não encontrado.');
   if(Number(body.revision)!==Number(record.data.document.rev)||Number(body.configRevision)!==Number(config.data?.document?.rev))return fail(res,409,'A escala ou os contatos mudaram. Atualize antes de enviar o link.');
   const p=getAssignment(record.data.document,key);
   if(!p)return fail(res,404,'Pessoa não encontrada na escala salva.');
   const token=randomBytes(32).toString('hex');
   const {error:le}=await db.from('confirmation_links').upsert({
    token_hash:hash(token),workspace_id:wid,cult_date:date,assignment_key:p.key,role_id:p.roleId,turn:p.turn,
    signature:hash(signature(p,config.data?.document?.contatos)),expires_at:expiresAt,created_at:new Date().toISOString()
   },{onConflict:'workspace_id,cult_date,role_id,turn'});
   if(le)throw le;
   return res.json({token,expiresAt});
  }

  if(route==='state'&&method==='GET'){
   const [cultos,config]=await Promise.all([
    db.from('cultos').select('document').eq('workspace_id',wid).order('date',{ascending:true}).limit(100),
    db.from('configs').select('document').eq('workspace_id',wid).maybeSingle()
   ]);
   if(cultos.error)throw cultos.error;if(config.error)throw config.error;
   return res.json({cultos:(cultos.data||[]).map(x=>x.document),
    config:config.data?.document||{id:'main',rev:1,contatos:[],orientacoes:ORIENTACOES}});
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
   const doc:Json={...previous.document,...fields,id:date,data:date,rev:previous.revision+1,atualizado:new Date().toISOString()};
   doc.avisos=reconcileConfirmations(previous.document,doc);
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
   const host='gestao-culto-som-do-ceu-vercel.vercel.app';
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
   },{onConflict:'workspace_id,user_id'});
   if(joinError)throw joinError;
   await db.from('invitations').delete().eq('token',token);
   return res.json({role:{role:invitation.role}});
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
  console.error('Erro no backend:',String((e as {code?:string})?.code||'internal'));
  return fail(res,500,'Erro interno. Consulte logs do backend.');
 }
}
// The public confirmation route authenticates a scoped high-entropy token.
// Every private route validates the user's JWT with Supabase Auth before any user data access.
// No secrets cross the network to the Vercel frontend.
Deno.serve(async(request:Request)=>{
 const headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'});
 let status=200;
 const res:VercelResponse={
  setHeader(key,value){headers.set(key,value);},
  status(code){status=code;return res;},
  json(value){return new Response(JSON.stringify(value),{status,headers});}
 };
 try{
  const u=new URL(request.url);
  const route=u.searchParams.get('route')||'';
  if(!route||route.length>200)return res.status(404).json({error:'Rota desconhecida.'});
  if(!['GET','POST','PUT','DELETE'].includes(request.method))return res.status(405).json({error:'Método não permitido.'});
  let body:unknown={};
  if(request.method==='POST'||request.method==='PUT'||request.method==='DELETE'){
   const size=Number(request.headers.get('content-length')||0);
   if(size>200000)return res.status(413).json({error:'Conteúdo muito grande.'});
   const raw=await request.text();
   if(raw.length>200000)return res.status(413).json({error:'Conteúdo muito grande.'});
   if(raw){try{body=JSON.parse(raw);}catch{return res.status(400).json({error:'JSON inválido.'});}}
   if(!body||typeof body!=='object'||Array.isArray(body))return res.status(400).json({error:'Formato inválido.'});
  }
  return await handler({query:{route},url:u.pathname,method:request.method,headers:{authorization:request.headers.get('authorization')||''},body},res);
 }catch{return res.status(500).json({error:'Falha interna.'});}
});
