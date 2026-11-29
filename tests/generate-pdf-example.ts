import {createRoteiroPdf} from '../src/pdf/roteiro.ts';
const rows=[
 {time:'09:50',minutes:5,moment:'Música ambiente',person:'Equipe de multimídia',songs:[],directions:['Telão: boas-vindas','Técnica: PA aberto']},
 {time:'09:55',minutes:5,moment:'Vídeo de abertura',person:'Equipe de multimídia',songs:[],directions:['Exibir vídeo e contagem regressiva','PA aberto para áudio']},
 {time:'10:00',minutes:3,moment:'Boas-vindas e oração',person:'Voluntário A',songs:[],directions:['Acolher visitantes, ler versículo e orar.','Telão: GC com nome','Microfone do auxiliar']},
 {time:'10:03',minutes:35,moment:'Louvor',person:'Equipe de louvor',songs:['Música de exemplo 1','Música de exemplo 2','Música de exemplo 3'],directions:['Telão: letras na ordem','Som da banda e luz de palco']},
 {time:'10:38',minutes:3,moment:'Intercessão',person:'Voluntário B',songs:[],directions:['Convidar à oração e escolher três alvos.','Microfone do ministro']},
 {time:'10:41',minutes:3,moment:'Dízimos e ofertas',person:'Voluntário B',songs:[],directions:['Lembrar PIX, QR Code e maquininha.','Telão: banner de generosidade']},
 {time:'10:44',minutes:35,moment:'Mensagem',person:'Pregador de exemplo',songs:[],directions:['Telão: pontos da mensagem','Microfone do pregador']},
 {time:'11:19',minutes:5,moment:'Apelo',person:'Pregador de exemplo',songs:[],directions:['Entrada da banda']},
 {time:'11:24',minutes:3,moment:'Encerramento',person:'Equipe de louvor',songs:['Música de encerramento'],directions:['Telão: ótima semana']}
];
createRoteiroPdf({date:'6 de dezembro de 2026',isoDate:'2026-12-06',title:'Exemplo de roteiro',preacher:'Pregador de exemplo',series:'',notes:'Exemplo fictício para validação de impressão. Conferir os microfones antes do início.',draft:false,turns:[{label:'MANHÃ',start:'09:50',end:'11:27',arrival:'09:40',rows,support:[{role:'Som / PA',name:'Voluntário C'},{role:'Recepção',name:'Voluntário D'}]}]}).save('roteiro-exemplo.pdf');
