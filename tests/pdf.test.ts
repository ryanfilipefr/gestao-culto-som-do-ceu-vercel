import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRoteiroPdf,pdfText,type RoteiroDocument} from '../src/pdf/roteiro.ts';
const turn={label:'MANHÃ',start:'09:50',end:'11:43',arrival:'09:40',rows:Array.from({length:17},(_,i)=>({
 time:'10:00',minutes:3,moment:'Momento '+i,person:'Pessoa de teste',
 songs:i===4?['Canção de teste','Louvor da manhã']:[],directions:['Telão: banner','Técnica: conferir microfone']
})),support:[{role:'Som / PA',name:'Voluntário de teste'}]};
const fixture:RoteiroDocument={date:'6 de dezembro de 2026',isoDate:'2026-12-06',title:'Celebração',preacher:'Pregador de teste',series:'',notes:'Observação de teste',draft:false,turns:[turn,{...turn,label:'NOITE'}]};
test('A4 com os dois turnos e bytes PDF válidos',()=>{
 const doc=createRoteiroPdf(fixture);
 assert.equal(doc.internal.pageSize.getWidth().toFixed(0),'210');
 assert.equal(doc.internal.pageSize.getHeight().toFixed(0),'297');
 assert.ok(doc.getNumberOfPages()>=2);
 const bytes=doc.output('arraybuffer');assert.ok(bytes.byteLength>3000);
 assert.equal(new TextDecoder().decode(bytes.slice(0,5)),'%PDF-');
});
test('campos longos paginam em vez de truncar tabela',()=>{
 const doc=createRoteiroPdf({...fixture,turns:[{...turn,rows:[{...turn.rows[0],songs:Array.from({length:25},(_,i)=>'Canção de louvor e adoração '+i+' título longo repetido para teste de quebra de linha')}]}],notes:'Observação operacional. '.repeat(300)});
 assert.ok(doc.getNumberOfPages()>1);assert.ok(doc.output('arraybuffer').byteLength>3000);
});
test('normaliza texto para fontes PDF padrão',()=>{assert.equal(pdfText('  Oração — louvor 🎵 '),'Oração - louvor');});
