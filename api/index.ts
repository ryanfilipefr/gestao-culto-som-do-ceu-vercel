import type { VercelRequest, VercelResponse } from '@vercel/node';

// Fixed server-to-server endpoint. The Supabase service credential stays inside its Edge Function.
const endpoint='https://eezrerxqeulysjmpqhhk.supabase.co/functions/v1/gestao-culto-api';
export default async function handler(req:VercelRequest,res:VercelResponse){
 res.setHeader('Cache-Control','private,no-store');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 res.setHeader('X-Content-Type-Options','nosniff');
 const route=typeof req.query.route==='string'?req.query.route:'';
 if(!route||route.length>200)return res.status(404).json({error:'Rota desconhecida.'});
 const method=req.method||'GET';
 if(!['GET','POST','PUT','DELETE'].includes(method))return res.status(405).json({error:'Método não permitido.'});
 try{
  const headers:Record<string,string>={'Content-Type':'application/json'};
  if(typeof req.headers.authorization==='string')headers.Authorization=req.headers.authorization;
  const body=method==='GET'?undefined:typeof req.body==='string'?req.body:JSON.stringify(req.body??{});
  if(body&&body.length>200000)return res.status(413).json({error:'Conteúdo muito grande.'});
  const upstream=await fetch(endpoint+'?route='+encodeURIComponent(route),{method,headers,body,redirect:'error',signal:AbortSignal.timeout(20000)});
  const result=await upstream.text();
  try{return res.status(upstream.status).json(JSON.parse(result));}
  catch{return res.status(502).json({error:'Resposta inesperada do servidor.'});}
 }catch{return res.status(502).json({error:'Servidor indisponível. Tente novamente.'});}
}
