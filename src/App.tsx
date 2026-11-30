import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, auth, invitesClient } from './platform';
import { assignments, ROLES, mergeConfirmationOnly, type Assignment } from './shared/assignments';
import { createRoteiroPdf, type RoteiroDocument } from './pdf/roteiro';
import {
  CalendarDays,
  ListChecks,
  ContactRound,
  BellRing,
  Users,
  FileText,
  Sparkles,
  Plus,
  Download,
  Printer,
  Save,
  RefreshCcw,
  LogOut,
  Music2,
  MoreHorizontal,
  Clock3,
  ArrowRight,
  X,
  CheckCircle2,
  AlertTriangle,
  Send,
  ChevronRight,
  Trash2,
  MessageCircle,
  Link2,
  Copy,
  Mail,
  ShieldCheck,
} from 'lucide-react';

type AnyObj = Record<string, any>;
const SONGS: [string, string, number, string?][] = [
  ['louvor', 'Louvor', 5],
  ['pos', 'Pós-apelo', 1],
  ['kids', 'Crianças', 1, 'kids'],
  ['ceia', 'Santa Ceia', 2, 'ceia'],
  ['fim', 'Encerramento', 1],
];
const SECTIONS = [
  {
    name: 'Abertura',
    color: '#4A1736',
    moments: [
      ['ambiente', 'Música ambiente', 5, 'multi'],
      ['abertura', 'Vídeo de abertura e contagem regressiva', 5, 'multi'],
      ['boasvindas', 'Boas-vindas e oração', 3, 'abert'],
    ],
  },
  {
    name: 'Louvor e generosidade',
    color: '#D4145A',
    moments: [
      ['louvor', 'Louvor', 35, 'louv'],
      ['danca', 'Apresentação da dança', 5, 'danca', 'danca'],
      ['intercessao', 'Oração e intercessão', 3, 'inter'],
      ['ofertas', 'Dízimos e ofertas', 3, 'inter'],
    ],
  },
  {
    name: 'Palavra',
    color: '#F15A3B',
    moments: [
      ['recados', 'Vídeo de recados', 3, 'com'],
      ['visitantes', 'Boas-vindas aos visitantes', 4, 'preg'],
      ['abraco', 'Momento do abraço', 2, 'preg'],
      ['mensagem', 'Mensagem', 35, 'preg'],
      ['apelo', 'Apelo', 5, 'preg'],
      ['posapelo', 'Música pós-apelo', 5, 'louv'],
    ],
  },
  {
    name: 'Kids',
    color: '#B5487A',
    moments: [
      ['kids', 'Entrada e apresentação das crianças', 13, 'kidsr', 'kids'],
    ],
  },
  {
    name: 'Ceia e envio',
    color: '#7A1F45',
    moments: [
      ['ceia', 'Santa Ceia', 15, 'preg', 'ceia'],
      ['bencao', 'Bênção do envio', 2, 'preg'],
      ['encerramento', 'Música de encerramento', 3, 'louv'],
    ],
  },
];
const TECH_CUES: Record<string, [string, string]> = {
  ambiente: ['BEM-VINDOS À SUA CASA', 'PA aberto · auditório escuro'],
  abertura: ['Vídeos na sequência combinada', 'PA aberto para áudio'],
  boasvindas: ['GC nome', 'Microfone do auxiliar'],
  louvor: ['Letras na sequência · GC líder', 'Som da banda e luz de palco'],
  danca: ['Logo · música de dança', 'PA aberto · luz de palco'],
  intercessao: ['GC nome', 'Microfone do ministro'],
  ofertas: ['Banner Gratidão e Generosidade', 'Teclado em ambiência'],
  recados: ['Vídeo de recados', 'Luzes apagadas · PA aberto'],
  visitantes: ['Banner de boas-vindas', 'Luzes e PA abertos'],
  abraco: ['Vídeo do abraço', 'Luzes acesas · púlpito e água'],
  mensagem: ['GC mensagem (3 pontos)', 'Microfone do pregador'],
  apelo: ['GC decisão', 'Entrada da banda'],
  posapelo: ['Letra da música', 'Teclado em ambiência'],
  kids: ['Logo · vídeo das crianças', 'PA aberto · pais buscam filhos'],
  ceia: ['Letras · banner Ceia', 'Distribuição e recolhimento'],
  bencao: ['Logo da igreja', 'Preparar encerramento'],
  encerramento: ['Banner Ótima Semana', 'Vídeo de agradecimento'],
};

const STEPS: [number, string, string, string][] = [
  [
    -5,
    'Terça',
    'Copastor',
    'Preencher tema, músicas, escala e momentos especiais',
  ],
  [
    -5,
    'Terça',
    'Copastor',
    'Enviar os avisos individuais e a mensagem ao grupo',
  ],
  [
    -4,
    'Quarta',
    'Líder de louvor',
    'Enviar a sequência de músicas para lançamento',
  ],
  [-3, 'Quinta', 'Pregador', 'Enviar tema e três pontos da mensagem'],
  [
    -3,
    'Quinta',
    'Multimídia',
    'Preparar letras, banners, GCs, vídeos e pop-ups',
  ],
  [
    -2,
    'Sexta',
    'Copastor',
    'Conferir confirmações, cobrar respostas e substituir ausências',
  ],
  [-1, 'Sábado', 'Copastor', 'Enviar o roteiro final para os responsáveis'],
  [
    0,
    'Domingo',
    'Gestor',
    'Conferir equipe e equipamentos e acompanhar o roteiro',
  ],
];
const TABS: [string, string, typeof CalendarDays][] = [
  ['preencher', 'Preencher', CalendarDays],
  ['roteiro', 'Roteiro', FileText],
  ['avisos', 'Avisos', BellRing],
  ['semana', 'Semana', ListChecks],
  ['contatos', 'Contatos', ContactRound],
  ['equipe', 'Equipe', Users],
  ['pergunte', 'Pergunte', Sparkles],
];
const NAV_TITLE: AnyObj = {
  preencher: 'Planejamento do culto',
  roteiro: 'Roteiro do culto',
  avisos: 'Avisos da equipe',
  semana: 'Processo da semana',
  contatos: 'Contatos e orientações',
  equipe: 'Equipe e acesso',
  pergunte: 'Pergunte sobre o culto',
};
function formatDate(str: string, opts?: Intl.DateTimeFormatOptions) {
  if (!str) return '—';
  return new Date(str + 'T12:00:00').toLocaleDateString(
    'pt-BR',
    opts || { day: '2-digit', month: 'long', year: 'numeric' }
  );
}
function nextSunday(date?: string) {
  const d = date ? new Date(date + 'T12:00:00') : new Date();
  d.setHours(12, 0, 0, 0);
  const diff = (7 - d.getDay()) % 7 || (date ? 7 : 0);
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}
function firstAvailableSunday(cultos: AnyObj[]) {
  const occupied = new Set(cultos.map(c => c.data));
  let day = nextSunday();
  for (let index = 0; index < 520; index++) {
    if (!occupied.has(day)) return day;
    day = nextSunday(day);
  }
  throw new Error('Não há domingos disponíveis para criar mais cultos.');
}
function addMin(hhmm: string, delta: number) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm || '')) return '--:--';
  const [h, m] = hhmm.split(':').map(Number);
  const total = (((h * 60 + m + delta) % 1440) + 1440) % 1440;
  return (
    String(Math.floor(total / 60)).padStart(2, '0') +
    ':' +
    String(total % 60).padStart(2, '0')
  );
}
function roleName(c: AnyObj, key: string, turno: string) {
  if (key === 'preg') return c.pregador || '';
  return c.escala?.[key]?.[turno] || '';
}
function moments(c: AnyObj) {
  return SECTIONS.flatMap(section =>
    section.moments
      .filter(m => !m[4] || c[m[4]] === 'sim')
      .map(m => ({
        section: section.name,
        color: section.color,
        id: String(m[0]),
        name: String(m[1]),
        mins: Math.max(0, Math.min(180, Number(c.duracoes?.[m[0]] ?? m[2]) || 0)),
        role: String(m[3]),
      }))
  );
}
function schedule(c: AnyObj, turno: string) {
  let pos = 0;
  return moments(c).map(m => {
    const time = addMin(turno === 'm' ? c.preM : c.preN, pos);
    pos += m.mins;
    return {
      ...m,
      time,
      end: addMin(turno === 'm' ? c.preM : c.preN, pos),
      key: turno + '|' + m.id,
      person: roleName(c, m.role, turno),
    };
  });
}
const people = assignments;
function msgRoster(c: AnyObj) {
  const title =
    '*CULTO · ' +
    formatDate(c.data) +
    '*\n' +
    (c.titulo || 'Mensagem a definir') +
    '\nPregador: ' +
    (c.pregador || 'a definir');
  const esc = ROLES.filter(r => !r[2] || c[r[2]] === 'sim')
    .map(
      r =>
        '• ' +
        r[1] +
        ': manhã ' +
        (c.escala?.[r[0]]?.m || '—') +
        ' / noite ' +
        (c.escala?.[r[0]]?.n || '—')
    )
    .concat((c.funcoesExtras || [])
      .filter((r: AnyObj) => String(r.nome || '').trim())
      .map((r: AnyObj) => '• ' + r.nome + ': manhã ' + (r.m || '—') + ' / noite ' + (r.n || '—')))
    .join('\n');
  const music = SONGS.filter(s => !s[3] || c[s[3]] === 'sim')
    .flatMap(s =>
      (c.musicas?.[s[0]] || [])
        .filter(Boolean)
        .map((x: string) => '• ' + s[1] + ': ' + x)
    )
    .join('\n');
  return (
    title +
    '\n\n*ESCALA*\n' +
    esc +
    (music ? '\n\n*MÚSICAS*\n' + music : '') +
    '\n\nConfirme sua participação pelo link individual enviado pelo responsável.'
  );
}
function pct(c: AnyObj) {
  const fields = [
    c.tipo, c.titulo, c.pregador, c.preM, c.preN,
    c.ceia, c.kids, c.danca,
    c.escala?.gest?.m, c.escala?.gest?.n,
    c.escala?.abert?.m, c.escala?.louv?.m,
    c.escala?.inter?.m, c.escala?.multi?.m,
  ];
  const n = fields.filter(x => !!String(x || '').trim()).length;
  const song = (c.musicas?.louvor || []).filter(Boolean).length;
  return Math.round(((n + Math.min(5, song)) / (fields.length + 5)) * 100);
}
function elapsed(c: AnyObj) {
  return moments(c).reduce((sum, x) => sum + x.mins, 0);
}
function hasPhone(phone: string) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length === 10 || digits.length === 11 || ((digits.length === 12 || digits.length === 13) && digits.startsWith('55'));
}
function waLink(phone: string, text: string) {
  let clean = String(phone || '').replace(/\D/g, '');
  if (clean.length === 10 || clean.length === 11) clean = '55' + clean;
  return 'https://wa.me/' + clean + '?text=' + encodeURIComponent(text);
}
function arrivalTime(c: AnyObj, turn: string) {
  const start = schedule(c, turn).find(m => m.id === 'boasvindas')?.time || (turn === 'm' ? c.preM : c.preN);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start || '')) return 'a definir';
  return addMin(start, -20);
}
function formatDirection(template: string, c: AnyObj, turn: string) {
  const arrival = arrivalTime(c, turn);
  return (template || '')
    .replaceAll('{TURNO}', turn === 'm' ? 'manhã' : 'noite')
    .replaceAll('{DATA}', formatDate(c.data))
    .replaceAll('{CHEGADA}', arrival);
}
function buttonClass(active = false) {
  return active ? 'mini selected' : 'mini';
}

export default function App() {
  const [who, setWho] = useState<AnyObj | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [errorText, setErrorText] = useState('');
  const [notice, setNotice] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const googleEnabled = import.meta.env.VITE_GOOGLE_LOGIN_ENABLED === 'true';
  const [data, setData] = useState<AnyObj[]>([]);
  const [config, setConfig] = useState<AnyObj>({
    contatos: [],
    orientacoes: {},
    rev: 0,
  });
  const [date, setDate] = useState('');
  const dateRef = useRef('');
  const [draft, setDraft] = useState<AnyObj | null>(null);
  const [dirty, setDirty] = useState(false);
  const [cfgDirty, setCfgDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('preencher');
  const [showAllRoles, setShowAllRoles] = useState(false);
  const [planStep, setPlanStep] = useState<'info' | 'music' | 'team'>('info');
  const [deleteTarget, setDeleteTarget] = useState('');
  const [deleteWord, setDeleteWord] = useState('');
  const [turno, setTurno] = useState<'m' | 'n'>('m');
  const [menu, setMenu] = useState(false);
  const morePanelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!menu) return;
    const panel = morePanelRef.current;
    const items = Array.from(panel?.querySelectorAll<HTMLButtonElement>('button') || []);
    items[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenu(false);
      }
      if (event.key !== 'Tab' || !items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [menu]);
  const [team, setTeam] = useState<AnyObj[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('staff');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState('');
  const [share, setShare] = useState<{name:string;phone:string;email:string;message:string;url:string}|null>(null);
  const [statusFilter,setStatusFilter] = useState<'all'|'pending'|'sim'|'nao'>('all');
  const [pdfMode,setPdfMode] = useState<'m'|'n'|'both'>('both');
  const [pdfBusy,setPdfBusy] = useState(false);

  const isAdmin = role === 'owner' || role === 'admin';
  const loadState = useCallback(
    async (owner: boolean, preservedDate?: string) => {
      if (owner) await api.post('/api/setup', {});
      const response = await api.get('/api/state');
      const cultos = (response.data.cultos || []) as AnyObj[];
      const cfg = response.data.config;
      setData(cultos);
      setConfig(cfg);
      const requested = preservedDate || dateRef.current;
      const chosen =
        requested && cultos.some(c => c.data === requested)
          ? requested
          : cultos.find(c => c.data >= nextSunday())?.data ||
            cultos[cultos.length - 1]?.data ||
            '';
      const selected = cultos.find(c => c.data === chosen);
      dateRef.current = chosen;
      setDate(chosen);
      setDraft(selected ? structuredClone(selected) : null);
      setDirty(false);
      setCfgDirty(false);
    },
    []
  );

  useEffect(() => {
    let active = true;
    async function start() {
      try {
        const invite = invitesClient.getPendingCode();
        const user = await auth.getUser();
        if (!active) return;
        setWho(user);
        if (!user) return;
        if (invite) {
          await api.post('/api/team/join', { code: invite });
          invitesClient.clearPendingCode();
        }
        const me = await api.get('/api/me');
        if (!active) return;
        const r = me.data.role?.role || null;
        setRole(r);
        if (r) await loadState(r === 'owner');
      } catch (e) {
        if (active)
          setErrorText(
            'Não foi possível iniciar: ' + String((e as Error).message || e)
          );
      } finally {
        if (active) setInitializing(false);
      }
    }
    start();
    return () => {
      active = false;
    };
  }, [loadState]);

  useEffect(() => {
    if (!role || dirty || cfgDirty || busy) return;
    let cancelled=false;
    let inFlight=false;
    const onFocus=async()=>{
      if(cancelled||inFlight||document.visibilityState!=='visible')return;
      inFlight=true;
      try{
        const response=await api.get('/api/state');
        if(cancelled||dateRef.current!==date)return;
        const cultos=(response.data.cultos||[]) as AnyObj[];
        const selected=cultos.find(it=>it.data===date);
        setData(cultos);setConfig(response.data.config);
        setDraft(selected?structuredClone(selected):null);
      }catch{ /* Preserve last saved data when offline. */ }
      finally{inFlight=false;}
    };
    window.addEventListener('focus',onFocus);
    const interval=window.setInterval(()=>void onFocus(),tab==='avisos'?15000:60000);
    return()=>{cancelled=true;window.removeEventListener('focus',onFocus);window.clearInterval(interval);};
  },[role,dirty,cfgDirty,busy,date,tab]);

  const c = draft;
  const allPeople = useMemo(() => (c ? people(c) : []), [c]);
  const songsReady = useMemo(
    () =>
      c
        ? SONGS.filter(s => !s[3] || c[s[3]] === 'sim').reduce(
            (n, s) => n + (c.musicas?.[s[0]] || []).filter(Boolean).length,
            0
          )
        : 0,
    [c]
  );
  const missing = useMemo(
    () =>
      c
        ? allPeople.filter(p => {
            const contact = (config.contatos || []).find((ct: AnyObj) =>
              String(ct.nome || '').trim().toLowerCase() === p.name.trim().toLowerCase()
            );
            const number = p.phone !== '' ? p.phone : (contact?.whats || '');
            return !hasPhone(number);
          })
        : [],
    [c, allPeople, config]
  );

  function change(key: string, value: any) {
    setDraft(old => (old ? { ...old, [key]: value } : old));
    setDirty(true);
    setNotice('');
  }
  function changeNested(root: string, key: string, value: any) {
    if (!c) return;
    change(root, { ...(c[root] || {}), [key]: value });
  }
  function updateAssignment(roleId: string, turn: 'm' | 'n', field: 'name' | 'phone', value: string) {
    setDraft(old => {
      if (!old) return old;
      const oldName = String(old.escala?.[roleId]?.[turn] || '');
      const escala = { ...(old.escala || {}) };
      const telefones = { ...(old.telefones || {}) };
      const avisos = { ...(old.avisos || {}) };
      if (field === 'name') {
        const match = (config.contatos || []).find((ct: AnyObj) =>
          String(ct.nome || '').trim().toLowerCase() === value.trim().toLowerCase()
        );
        escala[roleId] = { ...(escala[roleId] || {}), [turn]: value };
        telefones[roleId] = { ...(telefones[roleId] || {}), [turn]: match?.whats || '' };
        if (oldName !== value && oldName) delete avisos[oldName + '|' + roleId + '|' + turn];
      } else {
        telefones[roleId] = { ...(telefones[roleId] || {}), [turn]: value };
      }
      return { ...old, escala, telefones, avisos };
    });
    setDirty(true);
    setNotice('');
  }
  function updateExtraRole(id: string, field: string, value: string) {
    setDraft(old => {
      if (!old) return old;
      const avisos = { ...(old.avisos || {}) };
      const updated = (old.funcoesExtras || []).map((r: AnyObj) => {
        if (r.id !== id) return r;
        if ((field === 'm' || field === 'n') && r[field] && r[field] !== value) {
          delete avisos[r[field] + '|' + id + '|' + field];
        }
        const next = { ...r, [field]: value };
        if (field === 'm' || field === 'n') {
          const match = (config.contatos || []).find((ct: AnyObj) =>
            String(ct.nome || '').trim().toLowerCase() === value.trim().toLowerCase()
          );
          next[field === 'm' ? 'telM' : 'telN'] = match?.whats || '';
        }
        return next;
      });
      return { ...old, funcoesExtras: updated, avisos };
    });
    setDirty(true);
    setNotice('');
  }
  function addExtraRole() {
    if (!c) return;
    if ((c.funcoesExtras || []).length >= 20) {
      setErrorText('Limite de 20 funções adicionais por culto.');
      return;
    }
    change('funcoesExtras', [...(c.funcoesExtras || []), {
      id: 'extra-' + crypto.randomUUID(), nome: '', m: '', n: '', telM: '', telN: ''
    }]);
    setShowAllRoles(true);
  }
  function removeExtraRole(id: string) {
    if (!c) return;
    const found = (c.funcoesExtras || []).find((r: AnyObj) => r.id === id);
    if (found && (found.m || found.n || found.nome) &&
        !window.confirm('Remover esta função e suas pessoas escaladas neste culto?')) return;
    change('funcoesExtras', (c.funcoesExtras || []).filter((r: AnyObj) => r.id !== id));
  }
  function removeMusic(group: string, index: number) {
    setDraft(old => {
      if (!old) return old;
      const list = [...(old.musicas?.[group] || [])];
      list.splice(index, 1);
      const prefix = group === 'pos' ? 'posapelo' : group === 'fim' ? 'encerramento' : group;
      const letras = Object.fromEntries(Object.entries(old.letras || {})
        .filter(([key]) => !key.startsWith(prefix)));
      return { ...old, musicas: { ...(old.musicas || {}), [group]: list }, letras };
    });
    setDirty(true);
    setNotice('');
  }
  function selectCulto(id: string) {
    if (dirty && !window.confirm('Há mudanças sem salvar. Descartar?')) return;
    const found = data.find(it => it.data === id);
    setDraft(found ? structuredClone(found) : null);
    dateRef.current = id;
    setDate(id);
    setDirty(false);
    setShowAllRoles(false);
    setPlanStep('info');
    setNotice('');
  }
  async function save() {
    if (!c || busy || !dirty) return;
    setBusy(true);
    setErrorText('');
    try {
      let fresh: AnyObj;
      try{
        fresh=(await api.put('/api/cultos/' + c.data, c)).data;
      }catch(error){
        if((error as Error & {status?:number}).status!==409)throw error;
        const baseline=data.find(it=>it.data===c.data);
        const latest=(await api.get('/api/state')).data;
        const remote=(latest.cultos||[]).find((it:AnyObj)=>it.data===c.data);
        const merged=baseline&&remote?mergeConfirmationOnly(baseline,c,remote):null;
        if(!merged)throw Error('Existe uma edição concorrente além das confirmações. Suas alterações continuam nesta tela; revise antes de recarregar.');
        // Only auto-retry if the remote edit changed confirmations, not planning data.
        fresh=(await api.put('/api/cultos/' + c.data, merged)).data;
      }
      setData(all => all.map(it => (it.data === fresh.data ? fresh : it)));
      setDraft(structuredClone(fresh));
      setDirty(false);
      setNotice('Alterações salvas com segurança.');
    } catch (e) {
      setErrorText(
        'Não foi possível salvar. ' + String((e as Error).message || e)
      );
    } finally {
      setBusy(false);
    }
  }
  async function createCulto() {
    if (busy) return;
    if (cfgDirty) {
      setErrorText('Salve ou descarte as alterações de Contatos antes de criar um culto.');
      return;
    }
    if (dirty && !window.confirm('Existem alterações sem salvar. Criar um culto vazio e descartar essas edições?')) return;
    const id = firstAvailableSunday(data);
    try {
      setBusy(true);
      setErrorText('');
      const res = await api.post('/api/cultos', { data: id });
      const all = [...data, res.data].sort((a, b) => a.data.localeCompare(b.data));
      setData(all);
      setDraft(structuredClone(res.data));
      dateRef.current = id;
      setDate(id);
      setDirty(false);
      setShowAllRoles(false);
      setPlanStep('info');
      setTab('preencher');
      setNotice('Culto de ' + formatDate(id) + ' criado do zero. Informe horários, mensagem, músicas e equipe.');
    } catch (e) {
      setErrorText('Não foi possível criar culto: ' + String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }
  async function deleteCulto() {
    if (!isAdmin || !deleteTarget || deleteWord !== 'EXCLUIR' || busy) return;
    try {
      setBusy(true);
      setErrorText('');
      const result = await api.delete('/api/cultos/' + encodeURIComponent(deleteTarget));
      if (!result.data.deleted) throw new Error('Este culto não foi encontrado. Atualize a lista.');
      const remaining = data.filter(it => it.data !== deleteTarget);
      const selected = remaining.find(it => it.data >= nextSunday()) || remaining[remaining.length - 1];
      setData(remaining);
      setDraft(selected ? structuredClone(selected) : null);
      setDate(selected?.data || '');
      dateRef.current = selected?.data || '';
      setDirty(false);
      setTab('preencher');
      setDeleteTarget('');
      setDeleteWord('');
      setNotice('Culto excluído. Nenhum outro culto foi alterado.');
    } catch (e) {
      setErrorText('Não foi possível excluir o culto: ' + String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }
  async function saveConfig() {
    if (!isAdmin || !cfgDirty) return;
    try {
      setBusy(true);
      const res = await api.put('/api/config', config);
      setConfig(res.data);
      setCfgDirty(false);
      setNotice('Contatos e orientações salvos para toda a equipe.');
    } catch (e) {
      setErrorText(
        'Erro ao salvar contatos: ' + String((e as Error).message || e)
      );
    } finally {
      setBusy(false);
    }
  }
  function updateConfig(key: string, value: any) {
    setConfig(old => ({ ...old, [key]: value }));
    setCfgDirty(true);
    setNotice('');
  }
  function changeContact(i: number, key: string, value: string) {
    const contacts = (config.contatos || []).map((ct: AnyObj, idx: number) =>
      idx === i ? { ...ct, [key]: value } : ct
    );
    updateConfig('contatos', contacts);
  }
  async function refresh() {
    if (
      (dirty || cfgDirty) &&
      !window.confirm('Descartar as alterações não salvas e recarregar?')
    )
      return;
    try {
      setBusy(true);
      await loadState(role === 'owner', date);
      setNotice('Dados atualizados do servidor.');
    } catch (e) {
      setErrorText(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }
  function exportRoteiro(openForPrint=false){
    if(!c||pdfBusy)return;
    if(dirty||cfgDirty){setErrorText('Salve as alterações antes de gerar o roteiro.');return;}
    setPdfBusy(true);setErrorText('');
    try{
      const operational:Record<string,string>={
        boasvindas:'Acolher visitantes e famílias, compartilhar um versículo breve, orar e entregar o microfone.',
        intercessao:'Convidar à oração, escolher 3 ou 4 alvos e fazer a transição para ofertas.',
        ofertas:'Apresentar PIX, QR Code e maquininha. Lembrar a transmissão e orar pelas ofertas.',
      };
      const selected=pdfMode==='both'?(['m','n'] as const):[pdfMode];
      const missingInformation=!c.titulo||!c.pregador||!c.tipo||!c.ceia||!c.kids||!c.danca||
        selected.some(t=>!((t==='m'?c.preM:c.preN)||'').match(/^([01]\d|2[0-3]):[0-5]\d$/)||
          schedule(c,t).some(m=>m.mins>0&&!m.person));
      const data:RoteiroDocument={
        date:formatDate(c.data),isoDate:c.data,title:String(c.titulo||'').trim(),
        preacher:String(c.pregador||'').trim(),series:c.tipo==='serie'?String(c.serie||'').trim():'',
        notes:String(c.obs||'').trim(),draft:!!missingInformation,
        turns:selected.map(t=>{
          const rows=schedule(c,t);
          const assigned=new Set(rows.filter(r=>r.person).map(r=>r.role));
          const start=String((t==='m'?c.preM:c.preN)||'');
          const validStart=/^([01]\d|2[0-3]):[0-5]\d$/.test(start);
          const turn=t==='m'?'Manhã':'Noite';
          return {
            label:turn.toUpperCase(),start:validStart?start:'',end:validStart?addMin(start,elapsed(c)):'',
            arrival:validStart?arrivalTime(c,t):'a definir',
            rows:rows.map(m=>{
              const key=m.id==='posapelo'?'pos':m.id==='encerramento'?'fim':m.id;
              return {
                time:m.time,minutes:m.mins,moment:m.name,person:m.person||'A definir',
                songs:(Array.isArray(c.musicas?.[key])?c.musicas[key]:[]).map((v:unknown)=>String(v||'').trim()).filter(Boolean),
                directions:[operational[m.id],TECH_CUES[m.id]?.[0]?'Telão: '+TECH_CUES[m.id][0]:'',TECH_CUES[m.id]?.[1]?'Técnica: '+TECH_CUES[m.id][1]:''].filter(Boolean)
              };
            }),
            support:allPeople.filter(p=>p.turn===t&&!assigned.has(p.roleId)).map(p=>({role:p.role,name:p.name}))
          };
        })
      };
      const pdf=createRoteiroPdf(data);
      const suffix=pdfMode==='both'?'manha-e-noite':pdfMode==='m'?'manha':'noite';
      if(openForPrint){
        // Abrir o PDF real em uma nova aba para imprimir pelo visualizador.
        const url=pdf.output('bloburl');
        const opened=window.open(String(url),'_blank');
        if(!opened){
          pdf.save('Roteiro-Som-do-Ceu-'+c.data+'-'+suffix+'.pdf');
          setNotice('O navegador bloqueou a nova aba. O PDF foi baixado para impressão.');
        }else{
          try{opened.opener=null;}catch{}
          setNotice('PDF aberto. Use a opção de impressão do visualizador.');
        }
      }else{
        pdf.save('Roteiro-Som-do-Ceu-'+c.data+'-'+suffix+'.pdf');
        setNotice('PDF gerado.');
      }
    }catch(e){setErrorText('Não foi possível gerar o PDF: '+String((e as Error).message||e));}
    finally{setPdfBusy(false);}
  }

  async function prepareConfirmation(p:Assignment,message:string,phone:string,mail:string){
    if(!c||linkBusy)return;
    if(dirty||cfgDirty){setErrorText('Salve a escala e os contatos antes de preparar o link.');return;}
    const targetDate=c.data;
    try{
      setLinkBusy(p.key);setErrorText('');
      const {data:link}=await api.post('/api/confirmations/link',{date:targetDate,key:p.key,revision:c.rev,configRevision:config.rev});
      if(dateRef.current!==targetDate)return;
      const url=location.origin+location.pathname+'#confirmar='+encodeURIComponent(link.token);
      setShare({name:p.name,phone,email:mail,url,message:message+'\n\nConfirme sua participação aqui (não precisa fazer login):\n'+url});
    }catch(e){setErrorText('Falha ao preparar confirmação: '+String((e as Error).message||e));}
    finally{setLinkBusy('');}
  }
  async function login(){
    try{setErrorText('');await auth.signInWithRedirect();}
    catch(e){setErrorText('Não foi possível entrar: '+String((e as Error).message||e));}
  }
  async function loginEmailLink(){
    if(emailBusy||!loginEmail.trim())return;
    setEmailBusy(true);setErrorText('');setNotice('');
    try{
      await auth.signInWithEmail(loginEmail);
      setNotice('Confira sua caixa de entrada e o spam. Abra o link de acesso no mesmo navegador.');
    }catch(e){setErrorText('Não foi possível enviar o link: '+String((e as Error).message||e));}
    finally{setEmailBusy(false);}
  }
  function leave() {
    void auth.signOut().then(() => {
      setWho(null);
      setRole(null);
      setData([]);
      setDraft(null);
    });
  }
  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Texto copiado.');
    } catch {
      setNotice('Selecione e copie o texto manualmente.');
    }
  }
  function downloadBackup() {
    if (!isAdmin) return;
    if (dirty || cfgDirty) { setErrorText('Salve suas alterações antes de exportar o backup.'); return; }
    if (!window.confirm('O backup contém dados pessoais dos voluntários. Salve em um local privado e protegido. Continuar?')) return;
    const payload = { version: 1, exportedAt: new Date().toISOString(), app: 'Gestão de Culto — Som do Céu', cultos: data, config };
    const file = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'backup-gestao-de-culto-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setNotice('Cópia de segurança gerada. Guarde o arquivo em local restrito.');
  }
  async function invite() {
    try {
      setBusy(true);
      const res = await api.post('/api/team/invite', {
        email: inviteEmail,
        role: inviteRole,
      });
      setNotice(
        res.data.emailed
          ? 'Convite enviado por e-mail.'
          : 'Convite criado. Copie o link abaixo.'
      );
      if (res.data.joinUrl) await copyText(res.data.joinUrl);
      setInviteEmail('');
      await fetchTeam();
    } catch (e) {
      setErrorText('Falha no convite: ' + String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }
  async function fetchTeam() {
    const res = await api.get('/api/team');
    setTeam(res.data.members || []);
  }
  useEffect(() => {
    if (tab === 'equipe' && isAdmin) void fetchTeam().catch(() => {});
  }, [tab, isAdmin]);
  async function ask() {
    if (!question.trim() || !c) return;
    setAiBusy(true);
    setAnswer('');
    try {
      const res = await api.post('/api/ask', {
        data: c.data,
        pergunta: question,
      });
      setAnswer(res.data.resposta);
    } catch (e) {
      setAnswer(
        'Não consegui consultar agora. ' + String((e as Error).message || e)
      );
    } finally {
      setAiBusy(false);
    }
  }

  function navigateTo(next: string) {
    setTab(next);
    setMenu(false);
    setNotice('');
    setErrorText('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function choosePlanStep(next: 'info' | 'music' | 'team') {
    setPlanStep(next);
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
  }
  if (initializing)
    return (
      <div className="center">
        <div className="loader" />
        <p>Abrindo Gestão de Culto…</p>
      </div>
    );
  if (!who || !role)
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="brand-mark"><Music2 size={30} strokeWidth={2} aria-hidden="true" /></div>
          <div className="eyebrow">ESCOLA DE VOLUNTÁRIOS</div>
          <h1>Gestão de Culto</h1>
          <p>
            Um lugar para organizar o culto de domingo, a escala, os avisos e o
            acompanhamento da equipe.
          </p>
          <div className="auth-pills">
            <span>Roteiro em tempo real</span>
            <span>Equipe alinhada</span>
            <span>Dados privados</span>
          </div>
          {!who ? (
            <>
              <form className="stack" onSubmit={e=>{e.preventDefault();void loginEmailLink();}}>
                <div className="field">
                  <label htmlFor="login-email">E-mail</label>
                  <input id="login-email" type="email" autoComplete="email" placeholder="seu@email.com" value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} required disabled={emailBusy}/>
                </div>
                <button className="primary wide" type="submit" disabled={emailBusy}>{emailBusy?'Enviando…':'Receber link de acesso'} <Mail size={18}/></button>
              </form>
              {googleEnabled?<button className="secondary wide" onClick={()=>void login()}>Entrar com Google <ChevronRight size={18}/></button>:<small>Login Google em configuração. O envio de e-mail está sujeito aos limites do serviço de autenticação.</small>}
              {notice && <p role="status">{notice}</p>}
            </>
          ) : (
            <div className="empty-box">
              <ShieldCheck />
              <strong>Não foi possível carregar seu espaço</strong>
              <p>Você entrou como {who.email || who.name}. Não é necessário receber convite para usar seu espaço pessoal.</p>
              <button onClick={()=>location.reload()} className="primary wide">Tentar novamente</button>
              <button onClick={leave} className="ghost">
                Sair da conta
              </button>
            </div>
          )}
          {errorText && <div className="error">{errorText}</div>}
          <small>
            Entre para criar seu espaço privado. Para colaborar com outra equipe, receba um convite.
          </small>
        </div>
      </div>
    );

  return (
    <div className="app">
      <header className="top">
        <div className="top-inner">
          <div className="logo">
            <div className="brand-mark small"><Music2 size={24} strokeWidth={2} aria-hidden="true" /></div>
            <div>
              <small>ESCOLA DE VOLUNTÁRIOS</small>
              <strong>Gestão de Culto</strong>
            </div>
          </div>
          <div className="header-actions">
            <div className="desktop-only">
              <label className="header-label">Culto selecionado</label>
              <select value={date} onChange={e => selectCulto(e.target.value)}>
                {data.map(it => (
                  <option key={it.data} value={it.data}>
                    {formatDate(it.data)}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="light-button"
              onClick={() => void createCulto()}
              disabled={busy}
            >
              <Plus size={16} /> Novo culto
            </button>

          </div>
        </div>
      </header>
      <nav className="nav no-print" aria-label="Navegação do sistema">
        <div className="nav-inner">
          <span className="nav-caption">ESPAÇO DE TRABALHO</span>
          {TABS.map(([key, label, Icon]) => (
            <button type="button" key={key as string}
              className={'tab ' + (tab === key ? 'active' : '')}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => navigateTo(key as string)}>
              <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
              <span>{label as string}</span>
            </button>
          ))}
          <div className="sidebar-foot">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Seus dados ficam protegidos</span>
          </div>
        </div>
      </nav>
      <nav className="mobile-bottom-nav no-print" aria-label="Navegação rápida">
        {TABS.slice(0, 4).map(([key, label, Icon]) => (
          <button type="button" key={key as string}
            className={'mobile-nav-item' + (tab === key ? ' active' : '')}
            aria-current={tab === key ? 'page' : undefined}
            onClick={() => navigateTo(key as string)}>
            <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
            <span>{key === 'preencher' ? 'Planejar' : label as string}</span>
          </button>
        ))}
        <button type="button" aria-label="Mais áreas" aria-expanded={menu}
          className={'mobile-nav-item' + (menu || ['contatos', 'equipe', 'pergunte'].includes(tab) ? ' active' : '')}
          onClick={() => setMenu(value => !value)}>
          <MoreHorizontal size={21} strokeWidth={1.9} aria-hidden="true" /><span>Mais</span>
        </button>
      </nav>
      {menu && (
        <div className="mobile-more-overlay no-print" onClick={() => setMenu(false)}>
          <div className="mobile-more-panel" ref={morePanelRef} role="dialog" aria-modal="true"
            aria-label="Mais áreas do sistema" onClick={event => event.stopPropagation()}>
            <div className="mobile-more-heading">
              <strong>Mais áreas</strong>
              <button type="button" aria-label="Fechar menu" onClick={() => setMenu(false)}>
                <X size={19} aria-hidden="true" />
              </button>
            </div>
            {TABS.slice(4).map(([key, label, Icon]) => (
              <button type="button" key={key as string}
                className={'mobile-more-option' + (tab === key ? ' active' : '')}
                onClick={() => navigateTo(key as string)}>
                <Icon size={20} aria-hidden="true" />
                <span>{label as string}</span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      )}
      <main className="main">
        <div className="toolbar">
          <div>
            <div className="eyebrow">
              DOMINGO, {c ? formatDate(c.data).toUpperCase() : ''}
            </div>
            <h2>{NAV_TITLE[tab]}</h2>
            <p className="muted">Igreja Som do Céu · Equipe de culto</p>
          </div>
          <div className="toolbar-actions">
            <select
              className="mobile-only culto-mobile"
              aria-label="Selecionar culto"
              value={date}
              onChange={e => selectCulto(e.target.value)}
            >
              {data.map(it => (
                <option key={it.data} value={it.data}>
                  {formatDate(it.data)}
                </option>
              ))}
            </select>
            <button
              className="secondary"
              onClick={() => void refresh()}
              disabled={busy}
            >
              <RefreshCcw size={15} />{' '}
              <span className="desktop-only">Atualizar</span>
            </button>
            {isAdmin && c && tab === 'preencher' && (
              <button type="button" className="delete-culto-button"
                onClick={() => { setDeleteWord(''); setDeleteTarget(c.data); }} disabled={busy}
                title="Excluir apenas o culto selecionado">
                <Trash2 size={15} /> Excluir culto
              </button>
            )}
            {tab === 'contatos'
              ? isAdmin && (
                  <button
                    className="primary"
                    onClick={() => void saveConfig()}
                    disabled={busy || !cfgDirty}
                  >
                    <Save size={16} /> Salvar contatos
                  </button>
                )
              : c &&
                tab !== 'equipe' &&
                tab !== 'pergunte' && (
                  <button
                    className="primary"
                    onClick={() => void save()}
                    disabled={busy || !dirty}
                  >
                    <Save size={16} /> {dirty ? 'Salvar alterações' : 'Salvo'}
                  </button>
                )}
          </div>
        </div>
        {notice && (
          <div className="success" role="status">
            <CheckCircle2 size={17} /> {notice}
          </div>
        )}
        {errorText && (
          <div className="error" role="alert">
            <AlertTriangle size={17} /> {errorText}{' '}
            <button onClick={() => setErrorText('')}>Fechar</button>
          </div>
        )}
        {c && (
          <>
            {tab === 'preencher' && (
              <div className="stack">
                <section className="plan-hero" aria-label="Resumo do culto">
                  <div className="plan-hero-top">
                    <div className="plan-hero-copy">
                      <span className="plan-kicker"><span className="plan-dot" /> CULTO EM PREPARAÇÃO</span>
                      <h3>{c.titulo?.trim() || 'Vamos preparar este domingo?'}</h3>
                      <p>Uma etapa por vez. Este culto tem sua própria escala, músicas e informações.</p>
                    </div>
                    <div className="plan-completion">
                      <strong>{pct(c)}<small>%</small></strong>
                      <span>preenchido</span>
                      <div className="progress" role="progressbar" aria-valuenow={pct(c)}
                        aria-valuemin={0} aria-valuemax={100} aria-label="Progresso do planejamento">
                        <div style={{ width: pct(c) + '%' }} />
                      </div>
                    </div>
                  </div>
                  <div className="plan-stepper" role="tablist" aria-label="Etapas do planejamento">
                    {([
                      ['info', 'Informações'], ['music', 'Músicas'], ['team', 'Equipe']
                    ] as const).map(([key, label], index) => (
                      <button type="button" key={key} id={'plan-tab-' + key} role="tab"
                        aria-selected={planStep === key}
                        aria-controls={'plan-panel-' + key}
                        className={'plan-step' + (planStep === key ? ' active' : '')}
                        onClick={() => choosePlanStep(key)}>
                        <span className="plan-step-number">{index + 1}</span><span>{label}</span>
                      </button>
                    ))}
                  </div>
                </section>
                <div className="plan-metrics" aria-label="Indicadores do culto">
                  <div className="plan-metric"><Clock3 size={20} aria-hidden="true" />
                    <div><strong>{c.preM || c.preN ? elapsed(c) + ' min' : 'A definir'}</strong><span>Duração prevista</span></div></div>
                  <div className="plan-metric"><Users size={20} aria-hidden="true" />
                    <div><strong>{allPeople.length}</strong><span>Pessoas escaladas</span></div></div>
                  <div className="plan-metric"><Music2 size={20} aria-hidden="true" />
                    <div><strong>{songsReady}</strong><span>Músicas cadastradas</span></div></div>
                  <div className="plan-metric"><AlertTriangle size={20} aria-hidden="true" />
                    <div><strong>{missing.length}</strong><span>Contatos pendentes</span></div></div>
                </div>
                <div className={'panel plan-section' + (planStep === 'info' ? '' : ' plan-hidden')}
                  id="plan-panel-info" role="tabpanel" aria-labelledby="plan-tab-info">
                  <h3>01 · Informações e horários</h3>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="culto-titulo">Título da mensagem</label>
                      <input id="culto-titulo"
                        value={c.titulo || ''}
                        placeholder="Tema da mensagem"
                        onChange={e => change('titulo', e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="culto-pregador">Pregador</label>
                      <input id="culto-pregador"
                        value={c.pregador || ''}
                        onChange={e => change('pregador', e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="culto-tipo">Tipo de mensagem</label>
                      <select id="culto-tipo"
                        value={c.tipo || ''}
                        onChange={e => change('tipo', e.target.value)}
                      >
                        <option value="">A definir</option>
                        <option value="avulsa">Mensagem avulsa</option>
                        <option value="serie">Série</option>
                      </select>
                    </div>
                    {c.tipo === 'serie' && (
                      <div className="field">
                        <label htmlFor="culto-serie">Nome da série</label>
                        <input id="culto-serie"
                          value={c.serie || ''}
                          onChange={e => change('serie', e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                  <div className="form-grid trip">
                    {(['ceia', 'kids', 'danca'] as const).map(k => (
                      <div className="field" key={k}>
                        <label>
                          {k === 'ceia'
                            ? 'Santa Ceia'
                            : k === 'kids'
                              ? 'Participação das crianças'
                              : 'Apresentação de dança'}
                        </label>
                        <div className="option-group" role="group" aria-label={
                          k === 'ceia' ? 'Santa Ceia' : k === 'kids' ? 'Participação das crianças' : 'Apresentação de dança'
                        }>
                          {['', 'sim', 'nao'].map(value => (
                            <button
                              key={value || 'a-definir'}
                              type="button"
                              className={buttonClass((c[k] || '') === value)}
                              aria-pressed={(c[k] || '') === value}
                              onClick={() => change(k, value)}
                            >
                              {value === '' ? 'A definir' : value === 'sim' ? 'Sim' : 'Não'}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="culto-hora-manha">Início de manhã</label>
                      <input id="culto-hora-manha"
                        type="time"
                        value={c.preM || ''}
                        onChange={e => change('preM', e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="culto-hora-noite">Início à noite</label>
                      <input id="culto-hora-noite"
                        type="time"
                        value={c.preN || ''}
                        onChange={e => change('preN', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
                <div className={'panel plan-section' + (planStep === 'music' ? '' : ' plan-hidden')}
                  id="plan-panel-music" role="tabpanel" aria-labelledby="plan-tab-music">
                  <h3>02 · Músicas em sequência</h3>
                  <p className="muted">
                    A ordem abaixo será usada no roteiro e nos avisos da equipe.
                  </p>
                  {SONGS.filter(s => !s[3] || c[s[3]] === 'sim').map(([key, label]) => (
                    <div className="song-block" key={key}>
                      <div className="mini-heading">{label}</div>
                      {Array.from({ length: Math.max(1, (c.musicas?.[key] || []).length) }, (_, i) => (
                        <div className="song-edit-row" key={i}>
                          <span className="song-order">{i + 1}</span>
                          <input aria-label={label + ' - música ' + (i + 1)}
                            value={c.musicas?.[key]?.[i] || ''} placeholder="Digite o nome da música"
                            onChange={e => {
                              const items = [...(c.musicas?.[key] || [])];
                              items[i] = e.target.value;
                              changeNested('musicas', key, items);
                            }} />
                          <button type="button" className="remove-item" aria-label={'Remover música ' + (i + 1)}
                            onClick={() => removeMusic(key, i)} title="Remover música">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                      <button type="button" className="add-inline" disabled={(c.musicas?.[key] || []).length >= 25}
                        onClick={() => changeNested('musicas', key, [...(c.musicas?.[key] || []), ''])}>
                        <Plus size={15} /> Adicionar música
                      </button>
                    </div>
                  ))}
                  <div className="flow-next">
                    <button type="button" className="secondary" onClick={() => choosePlanStep('info')}>Voltar</button>
                    <button type="button" className="primary" onClick={() => choosePlanStep('team')}>
                      Continuar para equipe <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className={'panel plan-section' + (planStep === 'team' ? '' : ' plan-hidden')}
                  id="plan-panel-team" role="tabpanel" aria-labelledby="plan-tab-team">
                  <h3>03 · Equipe de manhã e à noite</h3>
                  <p className="muted">
                    Digite o nome e o WhatsApp juntos, sem sair desta tela. Os números
                    ficam salvos neste culto, inclusive se a pessoa não estiver na agenda.
                    Os dois turnos são independentes.
                  </p>
                  <datalist id="names">
                    {(config.contatos || []).map((ct: AnyObj, i: number) => (
                      <option key={i} value={ct.nome} />
                    ))}
                  </datalist>
                  <div className="roster-table">
                    <div className="roster-head">
                      <span>Função</span><span>Manhã · nome e WhatsApp</span><span>Noite · nome e WhatsApp</span>
                    </div>
                    {ROLES.filter(r =>
                      (!r[2] || c[r[2]] === 'sim') &&
                      (showAllRoles || ['gest', 'lidvol', 'abert', 'louv', 'inter', 'multi'].includes(r[0]) ||
                        !!c.escala?.[r[0]]?.m || !!c.escala?.[r[0]]?.n)
                    ).map(([key, label]) => (
                      <div className="roster-line" key={key}>
                        <strong>{label}</strong>
                        {(['m', 'n'] as const).map(t => {
                          const name = String(c.escala?.[key]?.[t] || '');
                          const known = (config.contatos || []).find((ct: AnyObj) =>
                            String(ct.nome || '').trim().toLowerCase() === name.trim().toLowerCase()
                          );
                          const phone = c.telefones?.[key]?.[t] !== undefined
                            ? c.telefones[key][t] : (name ? known?.whats || '' : '');
                          return <div className="roster-slot" key={t}>
                            <input list="names" value={name} aria-label={label + ' · nome ' + (t === 'm' ? 'manhã' : 'noite')}
                              placeholder="Nome da pessoa" onChange={e => updateAssignment(key, t, 'name', e.target.value)} />
                            <input type="tel" inputMode="tel" value={phone}
                              aria-label={label + ' · WhatsApp ' + (t === 'm' ? 'manhã' : 'noite')}
                              placeholder="WhatsApp com DDD" onChange={e => updateAssignment(key, t, 'phone', e.target.value)} />
                            {(name || phone) && <button type="button" className="clear-person"
                              onClick={() => updateAssignment(key, t, 'name', '')}>Remover pessoa</button>}
                          </div>;
                        })}
                      </div>
                    ))}
                    {(c.funcoesExtras || []).map((r: AnyObj) => (
                      <div className="roster-line custom-roster-line" key={r.id}>
                        <div className="custom-role">
                          <input value={r.nome || ''} aria-label="Nome da função adicional"
                            placeholder="Nome da função" onChange={e => updateExtraRole(r.id, 'nome', e.target.value)} />
                          <button type="button" className="clear-person"
                            onClick={() => removeExtraRole(r.id)}>Remover função</button>
                        </div>
                        {(['m', 'n'] as const).map(t => {
                          const phoneKey = t === 'm' ? 'telM' : 'telN';
                          return <div className="roster-slot" key={t}>
                            <input list="names" value={r[t] || ''}
                              aria-label={(r.nome || 'Função adicional') + ' · nome ' + (t === 'm' ? 'manhã' : 'noite')}
                              placeholder="Nome da pessoa" onChange={e => updateExtraRole(r.id, t, e.target.value)} />
                            <input type="tel" inputMode="tel" value={r[phoneKey] || ''}
                              aria-label={(r.nome || 'Função adicional') + ' · WhatsApp ' + (t === 'm' ? 'manhã' : 'noite')}
                              placeholder="WhatsApp com DDD" onChange={e => updateExtraRole(r.id, phoneKey, e.target.value)} />
                            {(r[t] || r[phoneKey]) && <button type="button" className="clear-person"
                              onClick={() => updateExtraRole(r.id, t, '')}>Remover pessoa</button>}
                          </div>;
                        })}
                      </div>
                    ))}
                  </div>
                  <div className="row-actions roster-actions">
                    <button type="button" className="secondary" onClick={addExtraRole}>
                      <Plus size={15} /> Adicionar função
                    </button>
                  </div>
                  <button type="button" className="secondary more-roles" onClick={() => setShowAllRoles(value => !value)}>
                    {showAllRoles ? 'Mostrar somente funções principais' : '+ Som, luz, transmissão, recepção e outras funções'}
                  </button>
                  <div className="flow-next">
                    <button type="button" className="secondary" onClick={() => choosePlanStep('music')}>Voltar</button>
                    {dirty ? (
                      <button type="button" className="primary" onClick={() => void save()} disabled={busy}>
                        <Save size={17} aria-hidden="true" /> Salvar planejamento
                      </button>
                    ) : (
                      <button type="button" className="secondary" onClick={() => navigateTo('roteiro')}>
                        Ver roteiro <ArrowRight size={17} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <div className={'panel plan-section' + (planStep === 'info' ? '' : ' plan-hidden')}>
                  <h3>Observações para a equipe</h3>
                  <label className="field-label" htmlFor="culto-observacoes">Anotações e instruções especiais (opcional)</label>
                  <textarea id="culto-observacoes"
                    rows={4}
                    value={c.obs || ''}
                    onChange={e => change('obs', e.target.value)}
                    placeholder="Instruções para a equipe, mídias, equipamentos, avisos especiais…"
                  />
                  <div className="flow-next">
                    <span className="flow-next-hint">Você pode editar tudo novamente quando precisar.</span>
                    <button type="button" className="primary" onClick={() => choosePlanStep('music')}>
                      Continuar para músicas <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}
            {tab === 'roteiro' && (
              <div className="stack">
                {(!c.preM || !c.preN || !c.tipo || !c.ceia || !c.kids || !c.danca) && (
                  <div className="warning no-print">
                    <AlertTriangle size={17} /> O roteiro ainda tem informações a definir.
                    Confira horários e momentos especiais antes de compartilhar.
                  </div>
                )}
                <div className="panel head-strip">
                  <div>
                    <h3>{c.titulo || 'Mensagem a definir'}</h3>
                    <p>
                      {c.pregador || 'Pregador a definir'} ·{' '}
                      {c.tipo === 'serie'
                        ? c.serie || 'Série sem nome'
                        : c.tipo === 'avulsa' ? 'Mensagem avulsa' : 'Tipo a definir'}{' '}
                      · {elapsed(c)} minutos
                    </p>
                  </div>
                  <div className="pdf-actions no-print">
                    <label htmlFor="pdf-mode">Roteiro para</label>
                    <select id="pdf-mode" value={pdfMode} onChange={e=>setPdfMode(e.target.value as 'm'|'n'|'both')}>
                      <option value="both">Manhã e noite</option>
                      <option value="m">Somente manhã</option>
                      <option value="n">Somente noite</option>
                    </select>
                    <button type="button" className="primary" onClick={()=>exportRoteiro()} disabled={pdfBusy||dirty||cfgDirty}>
                      <Download size={17}/> Baixar PDF
                    </button>
                    <button type="button" className="secondary" onClick={()=>exportRoteiro(true)} disabled={pdfBusy||dirty||cfgDirty}>
                      <Printer size={16}/> Visualizar / imprimir
                    </button>
                    {(dirty||cfgDirty)&&<small>Salve as alterações para gerar o roteiro atualizado.</small>}
                  </div>
                </div>
                <div className="turn-control no-print">
                  {(['m', 'n'] as const).map(t => (
                    <button
                      key={t}
                      className={buttonClass(turno === t)}
                      onClick={() => setTurno(t)}
                    >
                      {t === 'm' ? '☀ Manhã' : '☾ Noite'}
                    </button>
                  ))}
                </div>
                {(['m', 'n'] as const).map(t => (
                  <div
                    key={t}
                    className={
                      'print-turn ' + (turno !== t ? 'hide-screen' : '')
                    }
                  >
                    <div className="print-title">
                      <strong>
                        ROTEIRO DE CULTO · {t === 'm' ? 'MANHÃ' : 'NOITE'}
                      </strong>
                      <span>
                        {formatDate(c.data)} · {t === 'm' ? c.preM : c.preN} até{' '}
                        {addMin(t === 'm' ? c.preM : c.preN, elapsed(c))}
                      </span>
                    </div>
                    <div className="schedule">
                      {schedule(c, t).map(m => (
                        <div
                          className={
                            'schedule-line ' +
                            (c.feito?.[m.key] ? 'completed' : '')
                          }
                          key={m.key}
                        >
                          <div className="schedule-time">
                            {m.time}
                            <small>{m.mins} min</small>
                            <label className="duration-control no-print">Minutos <input type="number" min={0} max={180} value={m.mins} aria-label={'Duração de ' + m.name} onChange={e => changeNested('duracoes', m.id, Math.max(0, Math.min(180, Number(e.target.value) || 0)))} /></label>
                          </div>
                          <div className="schedule-body">
                            <strong>{m.name}</strong>
                            <span>
                              {m.person || 'Responsável a definir'} ·{' '}
                              {m.section}
                            </span>
                            <span className="tech-cues">Telão: {TECH_CUES[m.id]?.[0] || '—'} · Som/Luz: {TECH_CUES[m.id]?.[1] || '—'}</span>
                            {(m.id === 'boasvindas' || m.id === 'intercessao') && config.orientacoes?.[m.role] && <details className="direction-details no-print"><summary>Direção para a função</summary><pre>{formatDirection(config.orientacoes[m.role], c, t)}</pre></details>}
                            {(m.id === 'louvor' ||
                              m.id === 'posapelo' ||
                              m.id === 'kids' ||
                              m.id === 'ceia' ||
                              m.id === 'encerramento') && (
                              <div className="song-mini">
                                {(
                                  c.musicas?.[
                                    m.id === 'posapelo'
                                      ? 'pos'
                                      : m.id === 'encerramento'
                                        ? 'fim'
                                        : m.id
                                  ] || []
                                )
                                  .filter(Boolean)
                                  .map((song: string, i: number) => (
                                    <label
                                      key={i}
                                      className={
                                        c.letras?.[m.id + i] ? 'done-text' : ''
                                      }
                                    >
                                      <input
                                        type="checkbox"
                                        checked={!!c.letras?.[m.id + i]}
                                        onChange={e =>
                                          changeNested(
                                            'letras',
                                            m.id + i,
                                            e.target.checked
                                          )
                                        }
                                      />{' '}
                                      {song}
                                    </label>
                                  ))}
                              </div>
                            )}
                          </div>
                          <button
                            className="check-button no-print"
                            aria-label="Marcar momento concluído"
                            onClick={() =>
                              changeNested('feito', m.key, !c.feito?.[m.key])
                            }
                          >
                            {c.feito?.[m.key] ? '✓' : '○'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="print-only print-sheet">
                  <div className="sheet-title">
                    <strong>IGREJA SOM DO CÉU · ROTEIRO DA CELEBRAÇÃO</strong>
                    <h2>Domingo, {formatDate(c.data)}</h2>
                    <p>{c.tipo === 'serie' ? 'Série: ' + c.serie : c.tipo === 'avulsa' ? 'Mensagem avulsa' : 'Tipo a definir'} · {c.titulo || 'Tema a definir'}</p>
                    <p>Pregador: {c.pregador || 'A definir'} · Manhã {c.preM || '--:--'}–{addMin(c.preM, elapsed(c))} · Noite {c.preN || '--:--'}–{addMin(c.preN, elapsed(c))}</p>
                    <p>Ceia: {c.ceia === 'sim' ? 'Sim' : c.ceia === 'nao' ? 'Não' : 'A definir'} · Crianças: {c.kids === 'sim' ? 'Sim' : c.kids === 'nao' ? 'Não' : 'A definir'} · Dança: {c.danca === 'sim' ? 'Sim' : c.danca === 'nao' ? 'Não' : 'A definir'}</p>
                  </div>
                  <table className="print-table">
                    <thead><tr><th>Min</th><th>Manhã</th><th>Noite</th><th>Momento / músicas</th><th>Responsáveis</th><th>Telão · Som · Luz</th></tr></thead>
                    <tbody>
                      {schedule(c, 'm').map((m, i) => {
                        const other = schedule(c, 'n')[i];
                        const key = m.id === 'posapelo' ? 'pos' : m.id === 'encerramento' ? 'fim' : m.id;
                        const songs = (c.musicas?.[key] || []).filter(Boolean);
                        return <tr key={m.id}>
                          <td>{m.mins}</td><td>{m.time}</td><td>{other?.time}</td>
                          <td><strong>{m.name}</strong>{songs.map((s: string, j: number) => <div key={j}>♪ {j + 1}. {s}</div>)}</td>
                          <td>{m.person || '—'}{other?.person && other.person !== m.person && <div>Noite: {other.person}</div>}</td>
                          <td>{TECH_CUES[m.id]?.[0] || '—'}<div>{TECH_CUES[m.id]?.[1] || ''}</div></td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                  {(c.funcoesExtras || []).some((r: AnyObj) => r.nome && (r.m || r.n)) &&
                    <div className="print-extras">
                      <strong>Outras funções</strong>
                      {(c.funcoesExtras || []).filter((r: AnyObj) => r.nome && (r.m || r.n))
                        .map((r: AnyObj) => <div key={r.id}>{r.nome}: manhã {r.m || '—'} / noite {r.n || '—'}</div>)}
                    </div>}
                  {c.obs && <p className="print-note"><strong>Observações:</strong> {c.obs}</p>}
                </div>
                {c.obs && (
                  <div className="panel print-obs">
                    <h4>Observações</h4>
                    <p>{c.obs}</p>
                  </div>
                )}
              </div>
            )}
            {tab === 'avisos' && (
              <div className="stack">
                <div className="stats-grid">
                  {[
                    ['Escalados', allPeople.length],
                    ['Pendentes', allPeople.filter(p=>!c.avisos?.[p.key]?.status).length],
                    [
                      'Avisados',
                      allPeople.filter(p => c.avisos?.[p.key]?.avisado).length,
                    ],
                    [
                      'Confirmaram',
                      allPeople.filter(p => c.avisos?.[p.key]?.status === 'sim')
                        .length,
                    ],
                    [
                      'Não vão',
                      allPeople.filter(p => c.avisos?.[p.key]?.status === 'nao')
                        .length,
                    ],
                  ].map(([name, value]) => (
                    <div className="stat-card" key={String(name)}>
                      <span>{name}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
                {missing.length > 0 && (
                  <div className="warning">
                    <AlertTriangle size={17} /> Falta WhatsApp válido ou
                    número cadastrado nesta escala ou nos Contatos:{' '}
                    {Array.from(new Set(missing.map(x => x.name))).join(', ')}.
                  </div>
                )}
                <div className="panel">
                  <h3>Mensagem para o grupo</h3>
                  <p className="muted">
                    Copie a escala completa ou compartilhe pelo WhatsApp.
                  </p>
                  <pre className="message">{msgRoster(c)}</pre>
                  <div className="row-actions">
                    <button
                      className="secondary"
                      onClick={() => void copyText(msgRoster(c))}
                    >
                      Copiar texto
                    </button>
                    <a
                      className="primary link-button"
                      href={waLink('', msgRoster(c))}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle size={16} /> Compartilhar
                    </a>
                  </div>
                </div>
                <div className="panel">
                  <h3>Avisos individuais</h3>
                  <p className="muted">
                    Prepare o link individual e compartilhe por WhatsApp, e-mail ou copie a mensagem.
                    O voluntário responde sem login e o sistema registra a confirmação automaticamente.
                    Abrir o WhatsApp não comprova o envio da mensagem. O link vence ao final do domingo.
                  </p>
                  <div className="confirmation-filter">
                    <label htmlFor="status-filter">Mostrar</label>
                    <select id="status-filter" value={statusFilter} onChange={e=>setStatusFilter(e.target.value as typeof statusFilter)}>
                      <option value="all">Todos os escalados</option>
                      <option value="pending">Aguardando resposta</option>
                      <option value="sim">Confirmados</option>
                      <option value="nao">Não vão</option>
                    </select>
                    <span>{dirty||cfgDirty?'Salve para sincronizar novas respostas.':'Atualização automática a cada 15 segundos.'}</span>
                  </div>
                  {!allPeople.length && (
                    <p>Ninguém escalado. Preencha a escala.</p>
                  )}
                  {allPeople.filter(p=>statusFilter==='all'||(statusFilter==='pending'?!c.avisos?.[p.key]?.status:c.avisos?.[p.key]?.status===statusFilter)).map(p => {
                    const ct = (config.contatos || []).find(
                      (x: AnyObj) =>
                        x.nome?.trim().toLowerCase() ===
                        p.name.trim().toLowerCase()
                    );
                    const phone = p.phone !== '' ? p.phone : (ct?.whats || '');
                    const status = c.avisos?.[p.key] || {};
                    const leader =
                      p.role === 'Gestão do culto' ||
                      p.role === 'Líder dos voluntários';
                    const dir =
                      p.role === 'Boas-vindas e oração'
                        ? 'abert'
                        : p.role === 'Intercessão e ofertas'
                          ? 'inter'
                          : '';
                    const msg =
                      'Olá, ' +
                      p.name +
                      '! Você está escalado para ' +
                      p.role +
                      ' no culto de ' +
                      formatDate(c.data) +
                      ', turno da ' +
                      (p.turn === 'm' ? 'manhã' : 'noite') +
                      '. Chegada: ' +
                      arrivalTime(c, p.turn) +
                      '. Por favor, confirme sua presença. Deus abençoe!' +
                      (leader ? '\n\n' + msgRoster(c) : '') +
                      (dir
                        ? '\n\n' +
                          formatDirection(
                            config.orientacoes?.[dir] || '',
                            c,
                            p.turn
                          )
                        : '');
                    return (
                      <div className="person-row" key={p.key}>
                        <div className="person-avatar">{p.name.charAt(0)}</div>
                        <div className="person-main">
                          <strong>{p.name}</strong>
                          <span>
                            {p.role} · {p.turn === 'm' ? 'Manhã' : 'Noite'}
                          </span>
                          <div className="row-actions">
                            <button type="button" className="primary confirmation-send" disabled={!!linkBusy||dirty||cfgDirty}
                              onClick={()=>void prepareConfirmation(p,msg,phone,ct?.email||'')}>
                              <Link2 size={15}/> {linkBusy===p.key?'Preparando…':'Enviar confirmação'}
                            </button>
                            {!hasPhone(phone)&&<span className="missing">Sem WhatsApp · copie o link</span>}
                          </div>
                        </div>
                        <div className="person-status">
                          <div className={'response-label '+(status.status==='sim'?'confirmed':status.status==='nao'?'declined':'pending')}>
                            {status.status==='sim'?'Confirmado':status.status==='nao'?'Não vai':'Aguardando resposta'}
                            {status.origem==='voluntario'&&<small>Resposta pelo link{status.respondidoEm?' · '+new Date(status.respondidoEm).toLocaleString('pt-BR',{timeZone:'America/Bahia'}):''}</small>}
                          </div>
                          <button
                            className={buttonClass(!!status.avisado)}
                            onClick={() =>
                              changeNested('avisos', p.key, {
                                ...status,
                                avisado: !status.avisado,
                              })
                            }
                          >
                            {status.avisado ? '✓ Avisado' : 'Avisado?'}
                          </button>
                          <div className="row-actions">
                            <button
                              className={buttonClass(status.status === 'sim')}
                              onClick={() =>
                                changeNested('avisos', p.key, {
                                  ...status,
                                  status: status.status === 'sim' ? '' : 'sim',
                                  origem: 'manual', respondidoEm: new Date().toISOString(),
                                })
                              }
                            >
                              Confirmou
                            </button>
                            <button
                              className={
                                'mini bad-button ' +
                                (status.status === 'nao' ? 'selected' : '')
                              }
                              onClick={() =>
                                changeNested('avisos', p.key, {
                                  ...status,
                                  status: status.status === 'nao' ? '' : 'nao',
                                  origem: 'manual', respondidoEm: new Date().toISOString(),
                                })
                              }
                            >
                              Não vai
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {tab === 'semana' && (
              <div className="stack">
                <div className="panel">
                  <h3>Oito etapas até domingo</h3>
                  <p className="muted">
                    Marque cada tarefa após concluir. Os prazos são calculados a
                    partir da data do culto.
                  </p>
                  <div className="steps">
                    {STEPS.map(([offset, day, owner, title], i) => {
                      const deadline = new Date(c.data + 'T12:00:00');
                      deadline.setDate(deadline.getDate() + offset);
                      const late =
                        !c.semana?.[i] &&
                        deadline.getTime() < new Date().setHours(0, 0, 0, 0);
                      const next =
                        !c.semana?.[i] &&
                        STEPS.slice(0, i).every((_, j) => !!c.semana?.[j]);
                      return (
                        <div
                          className={
                            'step ' +
                            (c.semana?.[i]
                              ? 'done'
                              : late
                                ? 'late'
                                : next
                                  ? 'next'
                                  : '')
                          }
                          key={i}
                        >
                          <div className="step-date">
                            <strong>{day}</strong>
                            <span>
                              {deadline.toLocaleDateString('pt-BR', {
                                day: '2-digit',
                                month: '2-digit',
                              })}
                            </span>
                          </div>
                          <div className="step-body">
                            <strong>
                              {owner} {late && <em>Atrasado</em>}
                              {next && !late && <em>Próximo</em>}
                            </strong>
                            <span>{title}</span>
                          </div>
                          <button
                            className="check-button"
                            aria-label="Concluir etapa"
                            onClick={() =>
                              changeNested(
                                'semana',
                                i.toString(),
                                !c.semana?.[i]
                              )
                            }
                          >
                            {c.semana?.[i] ? '✓' : '○'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
            {tab === 'contatos' && (
              <div className="stack">
                <div className="panel">
                  <div className="section-title">
                    <h3>Cadastro de voluntários</h3>
                    {isAdmin && (
                      <button
                        className="secondary"
                        onClick={() =>
                          updateConfig('contatos', [
                            ...(config.contatos || []),
                            { nome: '', whats: '', email: '' },
                          ])
                        }
                      >
                        <Plus size={15} /> Adicionar
                      </button>
                    )}
                  </div>
                  <p className="muted">
                    Agenda geral da equipe. Você também pode colocar nome e WhatsApp diretamente na escala de cada culto, sem cadastrar aqui primeiro.
                  </p>
                  {(config.contatos || []).map((ct: AnyObj, i: number) => (
                    <div className="contact-row" key={i}>
                      <div className="field">
                        <label>Nome na escala</label>
                        <input
                          disabled={!isAdmin}
                          value={ct.nome || ''}
                          onChange={e =>
                            changeContact(i, 'nome', e.target.value)
                          }
                        />
                      </div>
                      <div className="field">
                        <label>WhatsApp</label>
                        <input
                          disabled={!isAdmin}
                          type="tel"
                          value={ct.whats || ''}
                          onChange={e =>
                            changeContact(i, 'whats', e.target.value)
                          }
                          placeholder="(77) 9 9999-9999"
                        />
                      </div>
                      <div className="field">
                        <label>E-mail</label>
                        <input
                          disabled={!isAdmin}
                          type="email"
                          value={ct.email || ''}
                          onChange={e =>
                            changeContact(i, 'email', e.target.value)
                          }
                          placeholder="opcional"
                        />
                      </div>
                      {isAdmin && (
                        <button
                          className="danger-icon"
                          aria-label="Remover contato"
                          onClick={() => {
                            if (
                              window.confirm(
                                'Remover ' + (ct.nome || 'contato') + '?'
                              )
                            )
                              updateConfig(
                                'contatos',
                                config.contatos.filter(
                                  (_: any, j: number) => j !== i
                                )
                              );
                          }}
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="panel">
                  <h3>Direções por função</h3>
                  <p className="muted">
                    Editáveis pela administração e incluídas automaticamente nas
                    mensagens individuais.
                  </p>
                  {[
                    ['abert', 'Boas-vindas e oração'],
                    ['inter', 'Intercessão e ofertas'],
                  ].map(([key, label]) => (
                    <div className="field" key={key}>
                      <label>{label}</label>
                      <textarea
                        disabled={!isAdmin}
                        rows={8}
                        value={config.orientacoes?.[key] || ''}
                        onChange={e =>
                          updateConfig('orientacoes', {
                            ...config.orientacoes,
                            [key]: e.target.value,
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
            {tab === 'equipe' && (
              <div className="stack">
                {isAdmin ? (
                  <>
                    <div className="panel">
                      <h3>Convidar pessoas para acessar</h3>
                      <p className="muted">
                        Os convites são privados, por e-mail, e exigem login com
                        o mesmo endereço.
                      </p>
                      <div className="form-grid">
                        <div className="field">
                          <label>E-mail da pessoa</label>
                          <input
                            type="email"
                            value={inviteEmail}
                            placeholder="pessoa@exemplo.com"
                            onChange={e => setInviteEmail(e.target.value)}
                          />
                        </div>
                        <div className="field">
                          <label>Permissão</label>
                          <select
                            value={inviteRole}
                            onChange={e => setInviteRole(e.target.value)}
                          >
                            <option value="staff">
                              Equipe · acesso ao culto
                            </option>
                            <option value="admin">
                              Administração · também edita contatos e convites
                            </option>
                          </select>
                        </div>
                      </div>
                      <button
                        className="primary"
                        disabled={!inviteEmail.trim() || busy}
                        onClick={() => void invite()}
                      >
                        <Send size={16} /> Enviar convite
                      </button>
                    </div>
                    <div className="panel"><h3>Cópia de segurança</h3><p className="muted">Faça uma exportação JSON dos cultos, contatos e orientações. O arquivo contém dados privados da equipe.</p><div className="row-actions" style={{marginTop: 12}}><button className="secondary" onClick={downloadBackup}><Download size={16} /> Baixar backup</button></div></div>
                    <div className="panel">
                      <h3>Integrantes com acesso</h3>
                      {team.map(member => (
                        <div className="person-row" key={member.userId}>
                          <div className="person-avatar">
                            {String(member.name || member.email || 'U')
                              .slice(0, 1)
                              .toUpperCase()}
                          </div>
                          <div className="person-main">
                            <strong>
                              {member.name || member.email || 'Integrante'}
                            </strong>
                            <span>{member.email || ''}</span>
                          </div>
                          <span className="role-chip">
                            {member.role === 'owner'
                              ? 'Responsável'
                              : member.role === 'admin'
                                ? 'Administração'
                                : 'Equipe'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="panel">
                    <h3>Seu acesso à equipe</h3>
                    <p>
                      Você tem acesso aos cultos, à escala e aos avisos.
                      Convites e cadastro de contatos são gerenciados pela
                      administração.
                    </p>
                  </div>
                )}
                <div className="panel">
                  <h3>Sessão</h3>
                  <p>
                    {who.email || who.name} · {role}
                  </p>
                  <button className="secondary" onClick={leave}>
                    <LogOut size={15} /> Sair da conta
                  </button>
                </div>
              </div>
            )}
            {c && tab === 'pergunte' && (
              <div className="stack">
                <div className="panel ai-panel">
                  <div className="ai-icon">
                    <Sparkles size={26} />
                  </div>
                  <h3>O que você quer saber sobre este culto?</h3>
                  <p className="muted">
                    O assistente consulta os dados do culto selecionado. Não
                    altera informações.
                  </p>
                  <div className="suggestions">
                    {[
                      'Que horas começa a mensagem à noite?',
                      'Quem ainda não confirmou?',
                      'Qual é a escala de manhã?',
                      'O que falta preencher?',
                    ].map(q => (
                      <button
                        key={q}
                        className="mini"
                        onClick={() => setQuestion(q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  <div className="ask-row">
                    <input
                      value={question}
                      onChange={e => setQuestion(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') void ask();
                      }}
                      placeholder="Digite sua pergunta…"
                    />
                    <button
                      className="primary"
                      onClick={() => void ask()}
                      disabled={!question.trim() || aiBusy}
                    >
                      <Send size={16} /> {aiBusy ? 'Consultando…' : 'Perguntar'}
                    </button>
                  </div>
                  {answer && <div className="answer">{answer}</div>}
                </div>
              </div>
            )}
        {!c && !['contatos','equipe'].includes(tab) && <div className="panel empty-cults">
          <h3>Nenhum culto cadastrado</h3>
          <p className="muted">Crie o primeiro domingo para começar o planejamento, a escala e os avisos.</p>
          <button type="button" className="primary" onClick={() => void createCulto()} disabled={busy}>
            <Plus size={16} /> Criar culto
          </button>
        </div>}
        {share && <div className="confirm-overlay" onClick={()=>setShare(null)}>
          <section className="confirm-dialog confirmation-dialog" role="dialog" aria-modal="true" aria-label="Enviar confirmação de presença" onClick={e=>e.stopPropagation()}>
            <div className="section-title"><h3>Enviar para {share.name}</h3><button type="button" className="secondary" aria-label="Fechar" onClick={()=>setShare(null)}><X size={17}/></button></div>
            <p>Link individual, válido até o fim do domingo. Gerar outro link substitui o anterior para essa função. Não encaminhe a terceiros.</p>
            <pre className="message confirmation-message">{share.message}</pre>
            <div className="row-actions confirmation-actions">
              {hasPhone(share.phone)&&<a className="primary link-button" href={waLink(share.phone,share.message)} target="_blank" rel="noreferrer"><MessageCircle size={16}/> Abrir WhatsApp</a>}
              {share.email&&<a className="secondary link-button" href={'mailto:'+encodeURIComponent(share.email)+'?subject='+encodeURIComponent('Confirme sua escala')+'&body='+encodeURIComponent(share.message)}><Mail size={16}/> E-mail</a>}
              <button type="button" className="secondary" onClick={()=>void copyText(share.message)}><Copy size={16}/> Copiar mensagem</button>
              <button type="button" className="secondary" onClick={()=>void copyText(share.url)}><Link2 size={16}/> Copiar link</button>
            </div>
            <p className="muted">A resposta será registrada quando o voluntário escolher uma opção. Marque Avisado após realmente enviar a mensagem.</p>
          </section>
        </div>}
        {deleteTarget && <div className="confirm-overlay" role="presentation">
          <div className="confirm-dialog" role="dialog" aria-modal="true" aria-label="Confirmar exclusão do culto">
            <div className="confirm-icon"><Trash2 size={22} /></div>
            <h3>Excluir este culto?</h3>
            <p>Você vai remover o culto de <strong>{formatDate(deleteTarget)}</strong>, com seu roteiro,
              músicas, escala e confirmações. Esta ação não pode ser desfeita.</p>
            <label htmlFor="confirm-delete">Digite <strong>EXCLUIR</strong> para confirmar</label>
            <input id="confirm-delete" value={deleteWord} autoFocus
              onChange={e => setDeleteWord(e.target.value)} placeholder="EXCLUIR" />
            <div className="row-actions confirm-actions">
              <button type="button" className="secondary" disabled={busy}
                onClick={() => { setDeleteTarget(''); setDeleteWord(''); }}>Cancelar</button>
              <button type="button" className="danger-confirm" disabled={busy || deleteWord !== 'EXCLUIR'}
                onClick={() => void deleteCulto()}>{busy ? 'Excluindo…' : 'Excluir definitivamente'}</button>
            </div>
          </div>
        </div>}
        {(dirty || cfgDirty) && (
          <div className="mobile-save-bar no-print" role="status">
            <span><span className="pending-dot" /> Alterações não salvas</span>
            <button type="button" onClick={() => void (dirty ? save() : saveConfig())} disabled={busy}>
              <Save size={17} aria-hidden="true" /> {busy ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        )}
        <footer>
          <div>
            <strong>ESCOLA DE VOLUNTÁRIOS</strong>
            <span>Gestão de Culto · Igreja Som do Céu</span>
          </div>
          <span>
            {dirty || cfgDirty
              ? '● Alterações pendentes — salve antes de sair'
              : '✓ Dados sincronizados após salvar'}{' '}
            · Dados protegidos
          </span>
        </footer>
      </main>
    </div>
  );
}