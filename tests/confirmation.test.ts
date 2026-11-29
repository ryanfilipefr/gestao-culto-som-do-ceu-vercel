import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assignments,getAssignment,effectivePhone,signature,expiry,response,mergeConfirmationOnly,reconcileConfirmations} from '../src/shared/assignments.ts';
const sample={escala:{abert:{m:'Pessoa de teste',n:''},danca:{m:'Dança',n:''}},telefones:{abert:{m:'(77) 99999-0000'}},danca:'nao',funcoesExtras:[{id:'extra-lab',nome:'Apoio',m:'Voluntário A',n:'Voluntário B'}]};
test('turnos independentes, extras e funções desativadas',()=>{const a=assignments(sample);assert.equal(a.length,3);assert.equal(a.find(p=>p.roleId==='abert')?.turn,'m');assert.equal(a.some(p=>p.roleId==='danca'),false);});
test('assinatura muda com nome, telefone ou função',()=>{const p=getAssignment(sample,'Pessoa de teste|abert|m')!;assert.ok(p);assert.notEqual(signature(p,[]),signature({...p,name:'Outro'},[]));assert.notEqual(signature(p,[]),signature({...p,phone:'77999990001'},[]));assert.notEqual(signature(p,[]),signature({...p,turn:'n'},[]));assert.equal(signature(p,[]),signature({...p,phone:'+55 77 99999-0000'},[]));});
test('telefone da agenda quando não consta na escala',()=>{const p={...getAssignment(sample,'Pessoa de teste|abert|m')!,phone:''};assert.equal(effectivePhone(p,[{nome:'Pessoa de teste',whats:'77999990000'}]),'5577999990000');assert.notEqual(signature(p,[]),signature(p,[{nome:'Pessoa de teste',whats:'77999990000'}]));});
test('expiração no fim do domingo na Bahia e respostas válidas',()=>{assert.equal(expiry('2026-12-06'),'2026-12-07T02:59:59.000Z');assert.equal(response('sim'),'sim');assert.equal(response('nao'),'nao');assert.equal(response('maybe'),'');});

test('confirmação remota não apaga título que está sendo editado',()=>{
 const base={data:'2026-12-06',rev:1,titulo:'Antigo',avisos:{}};
 const local={...base,titulo:'Novo'};
 const remote={...base,rev:2,avisos:{'a|b|m':{status:'sim'}}};
 const merged=mergeConfirmationOnly(base,local,remote)!;
 assert.equal(merged.titulo,'Novo');assert.equal(merged.rev,2);assert.equal(merged.avisos['a|b|m'].status,'sim');
 assert.equal(mergeConfirmationOnly(base,local,{...remote,titulo:'Outro'}),null);
});
test('não sobrepõe duas respostas concorrentes para a mesma pessoa',()=>{
 const base={data:'2026-12-06',rev:1,avisos:{a:{status:''}}};
 assert.equal(mergeConfirmationOnly(base,{...base,avisos:{a:{status:'nao'}}},{...base,rev:2,avisos:{a:{status:'sim'}}}),null);
});
test('retira confirmação de uma função alterada, mantém demais',()=>{
 const previous={...sample,avisos:{'Pessoa de teste|abert|m':{status:'sim'},'Voluntário A|extra-lab|m':{status:'sim'}}};
 const next={...previous,telefones:{abert:{m:'77999990001'}}};
 const avisos=reconcileConfirmations(previous,next);
 assert.equal(avisos['Pessoa de teste|abert|m'],undefined);
 assert.equal(avisos['Voluntário A|extra-lab|m'].status,'sim');
});
