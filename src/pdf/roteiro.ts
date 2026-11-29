import {jsPDF} from 'jspdf';
import {autoTable} from 'jspdf-autotable';

type Row={time:string;minutes:number;moment:string;person:string;songs:string[];directions:string[]};
type Turn={label:string;start:string;end:string;arrival:string;rows:Row[];support:{role:string;name:string}[]};
export type RoteiroDocument={date:string;isoDate:string;title:string;preacher:string;series:string;notes:string;draft:boolean;turns:Turn[]};

// Dedicated A4 operational document. It never accepts private contacts,
// attendance statuses, confirmation links or administrative metadata.
export function pdfText(value:unknown){
 return String(value??'').normalize('NFC')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'')
  .replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/•/g,'-')
  .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g,'').trim();
}
const WINE:[number,number,number]=[107,39,74], INK:[number,number,number]=[45,40,45], MUTED:[number,number,number]=[96,87,94];
const PAGE_TOP=38, BOTTOM=276;
function line(doc:jsPDF,value:string,x:number,y:number,size=10,bold=false,color=INK){
 doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);doc.text(pdfText(value),x,y);
}
function wrapped(doc:jsPDF,value:string,y:number,size:number,bold:boolean,color:[number,number,number]){
 doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);
 const lines=doc.splitTextToSize(pdfText(value),186);
 doc.text(lines,12,y);
 return y+lines.length*(size*.40+0.4);
}
function header(doc:jsPDF,d:RoteiroDocument,t:Turn,continuation=false){
 doc.setFillColor(...WINE);doc.rect(12,11,3,15,'F');
 line(doc,'IGREJA SOM DO CÉU  /  ESCOLA DE VOLUNTÁRIOS',18,15,8.3,true,WINE);
 line(doc,'ROTEIRO DO CULTO',18,23,16,true,INK);
 doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(...WINE);
 doc.text(pdfText(t.label),198,23,{align:'right'});
 line(doc,d.date+(continuation?'  |  Continuação':''),12,32,9.6,false,MUTED);
 if(continuation)return PAGE_TOP;
 let y=wrapped(doc,d.title||'Tema a definir',41,12.2,true,INK)+1.5;
 if(d.series)y=wrapped(doc,'Série: '+d.series,y,9.5,false,MUTED)+1;
 if(d.preacher)y=wrapped(doc,'Pregador: '+d.preacher,y,10.5,true,INK)+2;
 const timing=(t.start?'Início: '+t.start+'  |  Término previsto: '+t.end:'Horário a definir')+
  (t.arrival&&t.arrival!=='a definir'?'  |  Chegada da equipe: '+t.arrival:'');
 doc.setFont('helvetica','normal');doc.setFontSize(9.2);
 const timingLines=doc.splitTextToSize(pdfText(timing),178);
 const height=Math.max(12,timingLines.length*4.2+6);
 doc.setFillColor(247,241,244);doc.roundedRect(12,y-2,186,height,2,2,'F');
 doc.setTextColor(...INK);doc.text(timingLines,16,y+3);
 y+=height+4;
 if(d.draft){y=wrapped(doc,'EM PREPARAÇÃO - confirme os dados pendentes antes de distribuir.',y,8.5,true,WINE)+1;}
 return y+2;
}
function endOfTable(doc:jsPDF){return (doc as jsPDF & {lastAutoTable?:{finalY:number}}).lastAutoTable?.finalY||PAGE_TOP;}
export function createRoteiroPdf(d:RoteiroDocument){
 const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
 doc.setProperties({title:'Roteiro do culto - '+d.isoDate,subject:'Roteiro de execução da celebração',author:'Gestão de Culto - Som do Céu'});
 d.turns.forEach((t,i)=>{
  if(i)doc.addPage();
  const first=doc.getNumberOfPages();
  // Very long text should not make the first-page header unusable.
  const clean={...d,title:d.title.slice(0,300),series:d.series.slice(0,140),preacher:d.preacher.slice(0,140)};
  const y=header(doc,clean,t);
  const drawContinuation=()=>{if(doc.getCurrentPageInfo().pageNumber!==first)header(doc,clean,t,true);};
  autoTable(doc,{
   startY:y,margin:{left:12,right:12,top:PAGE_TOP,bottom:17},
   head:[['HORÁRIO','MOMENTO / MÚSICAS','RESPONSÁVEL','EXECUÇÃO / TÉCNICA']],
   body:t.rows.map(r=>[
    pdfText((r.time==='--:--'?'A definir':r.time)+'\n'+r.minutes+' min'),
    pdfText(r.moment+(r.songs.length?'\n'+r.songs.map((v,i)=>(i+1)+'. '+v).join('\n'):'')),
    pdfText(r.person),pdfText(r.directions.join('\n'))
   ]),
   theme:'plain',showHead:'everyPage',rowPageBreak:'avoid',
   styles:{font:'helvetica',fontSize:9.4,textColor:INK,cellPadding:2.1,overflow:'linebreak',valign:'middle',lineColor:[226,219,223],lineWidth:.15},
   headStyles:{fillColor:WINE,textColor:[255,255,255],fontStyle:'bold',fontSize:8.2,cellPadding:2.4},
   alternateRowStyles:{fillColor:[250,248,249]},
   columnStyles:{0:{cellWidth:23,halign:'center',fontStyle:'bold'},1:{cellWidth:55},2:{cellWidth:36},3:{cellWidth:72,fontSize:9}},
   didDrawPage:drawContinuation,
   didParseCell:hook=>{if(hook.section==='body'&&hook.column.index===1&&hook.row.raw)hook.cell.styles.fontStyle='normal';}
  });
  let cursor=endOfTable(doc)+7;
  if(t.support.length){
   if(cursor>247){doc.addPage();cursor=header(doc,clean,t,true)+3;}
   line(doc,'EQUIPE DE APOIO',12,cursor,10,true,WINE);cursor+=3;
   const supportStartPage=doc.getCurrentPageInfo().pageNumber;
   autoTable(doc,{
    startY:cursor,margin:{left:12,right:12,top:PAGE_TOP,bottom:17},
    head:[['FUNÇÃO','RESPONSÁVEL']],body:t.support.map(p=>[pdfText(p.role),pdfText(p.name)]),
    theme:'plain',showHead:'everyPage',rowPageBreak:'avoid',
    styles:{font:'helvetica',fontSize:9.5,cellPadding:2.2,overflow:'linebreak',lineColor:[226,219,223],lineWidth:.15},
    headStyles:{fillColor:[245,238,242],textColor:WINE,fontStyle:'bold'},
    columnStyles:{0:{cellWidth:73},1:{cellWidth:113}},
    didDrawPage:()=>{if(doc.getCurrentPageInfo().pageNumber!==supportStartPage)header(doc,clean,t,true);}
   });cursor=endOfTable(doc)+7;
  }
  if(d.notes){
   if(cursor>249){doc.addPage();cursor=header(doc,clean,t,true)+4;}
   line(doc,'OBSERVAÇÕES OPERACIONAIS',12,cursor,10,true,WINE);cursor+=6;
   doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.setTextColor(...INK);
   const notes=doc.splitTextToSize(pdfText(d.notes),186);
   for(const value of notes){
    if(cursor>BOTTOM){doc.addPage();cursor=header(doc,clean,t,true)+4;doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.setTextColor(...INK);}
    doc.text(value,12,cursor);cursor+=4.5;
   }
  }
 });
 const pages=doc.getNumberOfPages();
 for(let p=1;p<=pages;p++){
  doc.setPage(p);doc.setDrawColor(220,211,217);doc.line(12,282,198,282);
  line(doc,'Som do Céu  |  Roteiro da celebração',12,287,8,false,MUTED);
  doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text('Página '+p+' de '+pages,198,287,{align:'right'});
 }
 return doc;
}
