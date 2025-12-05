import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged,
  signInWithCustomToken
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  onSnapshot, 
  updateDoc, 
  arrayUnion, 
  serverTimestamp,
  query,
  orderBy,
  limit
} from 'firebase/firestore';
import { 
  Sword, 
  Dices, 
  Send, 
  Users, 
  Flame, 
  Activity,
  Sparkles,
  BookOpen,
  MapPin,
  AlertTriangle,
  Search,
  Volume2,
  FileText,
  X,
  Loader,
  ChevronRight
} from 'lucide-react';

// --- CONFIGURAÇÃO FIREBASE & IA ---
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- UTILITÁRIOS DE ÁUDIO (PCM to WAV) ---
const pcmToWav = (value, sampleRate) => {
  const recordData = value;
  const wavBits = 16;
  const dataLength = recordData.length * (wavBits / 8);
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeString = (view, offset, string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * (wavBits / 8), true);
  view.setUint16(32, wavBits / 8, true);
  view.setUint16(34, wavBits, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < recordData.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, recordData[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }

  return buffer;
};

// --- BANCO DE DADOS DE CAMPISTAS ---
const KNOWN_CAMPERS = {
  // REGRA SECRETA
  "mauro": { redirect: "kai", specialMsg: "⚠️ ERRO DE ARQUIVO: Entrada corrompida. Redirecionando para registro ativo..." },

  // CHALÉ 1 - ZEUS
  "rodrigo": { name: "Rodrigo Branco", cabin: "Chalé 1 (Zeus)", stats: { FOR: 2, DES: 2, INT: 3, CAR: 3, PER: 2 }, pv: 9, maxPv: 9, weapon: "Espada/Raios", weaponDie: 8, traits: ["Líder Nato", "Estrategista", "Empático"] },
  "michel": { name: "Michel", cabin: "Chalé 1 (Zeus)", stats: { FOR: 2, DES: 3, INT: 1, CAR: 1, PER: 3 }, pv: 9, maxPv: 9, weapon: "Cimitarra", weaponDie: 6, traits: ["Observador", "Pavio Curto"] },

  // CHALÉ 3 - POSEIDON
  "elisa": { name: "Elisa", cabin: "Chalé 3 (Poseidon)", stats: { FOR: 2, DES: 3, INT: 1, CAR: 1, PER: 3 }, pv: 9, maxPv: 9, weapon: "Tridente", weaponDie: 8, traits: ["Indomável", "Mar em Fúria"] },
  "carlos": { name: "Carlos", cabin: "Chalé 3 (Poseidon)", stats: { FOR: 2, DES: 2, INT: 1, CAR: 4, PER: 1 }, pv: 6, maxPv: 6, weapon: "Improvisada", weaponDie: 6, traits: ["Caótico", "Amoroso", "Solitário"] },
  "caio": { name: "Caio", cabin: "Chalé 3 (Poseidon)", stats: { FOR: 1, DES: 2, INT: 3, CAR: 2, PER: 2 }, pv: 9, maxPv: 9, weapon: "Estratégia", weaponDie: 6, traits: ["Gentil", "Leal", "Intelectual"] },
  "raphael": { name: "Raphael 'Guedes'", cabin: "Chalé 3 (Poseidon)", stats: { FOR: 3, DES: 2, INT: 1, CAR: 2, PER: 2 }, pv: 9, maxPv: 9, weapon: "Espadas Onduladas", weaponDie: 8, traits: ["Tatuagens Maori", "Tempestade Oculta"] },
  "nicoly": { name: "Nicoly (Bellatrix)", cabin: "Chalé 3 (Poseidon)", stats: { FOR: 1, DES: 2, INT: 2, CAR: 2, PER: 2 }, pv: 6, maxPv: 6, weapon: "Água", weaponDie: 6, traits: ["Misteriosa", "Novata"] },
  "lilly": { name: "Lilly", cabin: "Chalé 3 (Poseidon)", stats: { FOR: 1, DES: 2, INT: 2, CAR: 2, PER: 2 }, pv: 6, maxPv: 6, weapon: "Água", weaponDie: 6, traits: ["Sociável", "Novata"] },

  // CHALÉ 4 - DEMÉTER
  "duda": { name: "Duda", cabin: "Chalé 4 (Deméter)", stats: { FOR: 1, DES: 2, INT: 2, CAR: 2, PER: 3 }, pv: 6, maxPv: 6, weapon: "Natureza", weaponDie: 6, traits: ["Reservada", "Cura Orgânica"] },

  // CHALÉ 5 - ARES
  "nix": { name: "NIX", cabin: "Chalé 5 (Ares)", stats: { FOR: 4, DES: 3, INT: 1, CAR: 2, PER: 2 }, pv: 12, maxPv: 12, weapon: "Mestre de Armas", weaponDie: 8, traits: ["Caótico", "Nobre", "Cozinheiro"] },
  "afro-samurai": { name: "Afro-Samurai", cabin: "Chalé 5 (Ares)", stats: { FOR: 3, DES: 3, INT: 2, CAR: 1, PER: 3 }, pv: 9, maxPv: 9, weapon: "Katana", weaponDie: 8, traits: ["Silencioso", "Letal"] },
  "miguel": { name: "Miguel", cabin: "Chalé 5 (Ares)", stats: { FOR: 2, DES: 2, INT: 1, CAR: 1, PER: 2 }, pv: 6, maxPv: 6, weapon: "Espada", weaponDie: 6, traits: ["Esforçado", "Aprendiz"] },

  // CHALÉ 6 - ATENA
  "rick": { name: "Rick", cabin: "Chalé 6 (Atena)", stats: { FOR: 1, DES: 3, INT: 4, CAR: 2, PER: 2 }, pv: 12, maxPv: 12, weapon: "Lança Retrátil", weaponDie: 8, traits: ["Estrategista", "Líder Relutante"] },
  "peter": { name: "David (Peter)", cabin: "Chalé 6 (Atena)", stats: { FOR: 2, DES: 2, INT: 3, CAR: 2, PER: 1 }, pv: 9, maxPv: 9, weapon: "Tática", weaponDie: 6, traits: ["Voz de Liderança", "Lógico"] },
  "marcos": { name: "Marcos", cabin: "Chalé 6 (Atena)", stats: { FOR: 1, DES: 2, INT: 3, CAR: 1, PER: 2 }, pv: 9, maxPv: 9, weapon: "Adaga", weaponDie: 6, traits: ["Reservado", "Pragmático"] },
  "yuko": { name: "Yuko", cabin: "Chalé 6 (Atena)", stats: { FOR: 1, DES: 2, INT: 3, CAR: 1, PER: 2 }, pv: 9, maxPv: 9, weapon: "Arco", weaponDie: 6, traits: ["Metódica", "Detalhsita"] },

  // CHALÉ 7 - APOLO
  "ju": { name: "Ju", cabin: "Chalé 7 (Apolo)", stats: { FOR: 1, DES: 3, INT: 3, CAR: 3, PER: 2 }, pv: 9, maxPv: 9, weapon: "Arco", weaponDie: 6, traits: ["Maternal", "Bailarina", "Curadora"] },
  "nai": { name: "Nai", cabin: "Chalé 7 (Apolo)", stats: { FOR: 1, DES: 3, INT: 2, CAR: 4, PER: 2 }, pv: 9, maxPv: 9, weapon: "Lira Dourada/Voz", weaponDie: 6, traits: ["Voz Mágica", "Musa"] },
  "nicole": { name: "Nicole", cabin: "Chalé 7 (Apolo)", stats: { FOR: 2, DES: 2, INT: 2, CAR: 1, PER: 3 }, pv: 6, maxPv: 6, weapon: "Lança", weaponDie: 6, traits: ["Profética", "Curiosa"] },
  "lin": { name: "Lin", cabin: "Chalé 7 (Apolo)", stats: { FOR: 1, DES: 2, INT: 2, CAR: 2, PER: 3 }, pv: 6, maxPv: 6, weapon: "Adaga", weaponDie: 4, traits: ["Cozinheira", "Leal"] },
  "kay": { name: "Kay", cabin: "Chalé 7 (Apolo)", stats: { FOR: 1, DES: 2, INT: 2, CAR: 2, PER: 2 }, pv: 6, maxPv: 6, weapon: "Arco", weaponDie: 6, traits: ["Protetora", "Novata"] },

  // CHALÉ 9 - HEFESTO
  "mufasa": { name: "Mufasa", cabin: "Chalé 9 (Hefesto)", stats: { FOR: 3, DES: 2, INT: 4, CAR: 1, PER: 2 }, pv: 12, maxPv: 12, weapon: "Martelo", weaponDie: 8, traits: ["Lendário", "Ferreiro Mestre"] },
  "will": { name: "Will", cabin: "Chalé 9 (Hefesto)", stats: { FOR: 3, DES: 2, INT: 4, CAR: 1, PER: 2 }, pv: 12, maxPv: 12, weapon: "Escudo Ofensivo", weaponDie: 8, traits: ["Visionário", "Engenheiro"] },
  "giovana": { name: "Giovana", cabin: "Chalé 9 (Hefesto)", stats: { FOR: 2, DES: 2, INT: 3, CAR: 1, PER: 2 }, pv: 9, maxPv: 9, weapon: "Engenharia", weaponDie: 6, traits: ["Aprendiz", "Mágica"] },
  "alex": { name: "Alex", cabin: "Chalé 9 (Hefesto)", stats: { FOR: 2, DES: 2, INT: 3, CAR: 1, PER: 2 }, pv: 9, maxPv: 9, weapon: "Rifle", weaponDie: 8, traits: ["Longo Alcance", "Aprendiz"] },

  // CHALÉ 10 - AFRODITE
  "tyler": { name: "Tyler", cabin: "Chalé 10 (Afrodite)", stats: { FOR: 1, DES: 2, INT: 2, CAR: 5, PER: 2 }, pv: 6, maxPv: 6, weapon: "Charme/Adaga", weaponDie: 4, traits: ["Sedutor", "Indomável"] },

  // CHALÉ 11 - HERMES
  "rodrigues": { name: "Rodrigues", cabin: "Chalé 11 (Hermes)", stats: { FOR: 2, DES: 3, INT: 2, CAR: 3, PER: 2 }, pv: 9, maxPv: 9, weapon: "Adagas", weaponDie: 6, traits: ["Provocador", "Ladino"] },
  "rambo": { name: "Emilly (Rambo)", cabin: "Chalé 11 (Hermes)", stats: { FOR: 3, DES: 2, INT: 2, CAR: 1, PER: 2 }, pv: 9, maxPv: 9, weapon: "Arsenal", weaponDie: 8, traits: ["Militar", "Letal"] },
  "kai": { name: "Kai", cabin: "Chalé 11 (Hermes)", stats: { FOR: 1, DES: 3, INT: 2, CAR: 1, PER: 3 }, pv: 9, maxPv: 9, weapon: "Areia/Adaga", weaponDie: 4, traits: ["Sem Memória", "Marcas Antigas"] },

  // CHALÉ 12 - DIONÍSIO
  "bela": { name: "Bela", cabin: "Chalé 12 (Dionísio)", stats: { FOR: 1, DES: 2, INT: 2, CAR: 4, PER: 3 }, pv: 6, maxPv: 6, weapon: "Ilusões", weaponDie: 6, traits: ["Festeira", "Misteriosa"] },

  // CHALÉ 13 - HADES
  "amora": { name: "Amora", cabin: "Chalé 13 (Hades)", stats: { FOR: 3, DES: 3, INT: 2, CAR: 1, PER: 3 }, pv: 9, maxPv: 9, weapon: "Ferro Estígio", weaponDie: 8, traits: ["Feroz", "Rosa Negra"] },
  "wander": { name: "Wander", cabin: "Chalé 13 (Hades)", stats: { FOR: 2, DES: 3, INT: 2, CAR: 1, PER: 2 }, pv: 9, maxPv: 9, weapon: "Foices", weaponDie: 6, traits: ["Sombrio", "Fogo Sombrio"] },
  "ramon": { name: "Ramon", cabin: "Chalé 13 (Hades)", stats: { FOR: 2, DES: 4, INT: 2, CAR: 1, PER: 3 }, pv: 12, maxPv: 12, weapon: "Oculta", weaponDie: 6, traits: ["Fantasma", "Observador"] },
  "atius": { name: "Atius", cabin: "Chalé 13 (Hades)", stats: { FOR: 2, DES: 2, INT: 3, CAR: 2, PER: 3 }, pv: 9, maxPv: 9, weapon: "Ferro Estígio", weaponDie: 6, traits: ["Perspicaz", "Humor Negro"] },
  "wilber": { name: "Wilber", cabin: "Chalé 13 (Hades)", stats: { FOR: 2, DES: 2, INT: 2, CAR: 1, PER: 3 }, pv: 6, maxPv: 6, weapon: "Escudo", weaponDie: 6, traits: ["Protetor", "Curioso"] },
  "bekah": { name: "Bekah", cabin: "Chalé 13 (Hades)", stats: { FOR: 1, DES: 2, INT: 3, CAR: 1, PER: 4 }, pv: 9, maxPv: 9, weapon: "Magia", weaponDie: 6, traits: ["Introspectiva", "Gato Preto"] },

  // CHALÉ 17 - NIKE
  "meses": { name: "Meses", cabin: "Chalé 17 (Nike)", stats: { FOR: 4, DES: 3, INT: 2, CAR: 1, PER: 2 }, pv: 12, maxPv: 12, weapon: "Espada/Escudo", weaponDie: 8, traits: ["Elite", "Vitória"] },
  "valen": { name: "Valen", cabin: "Chalé 17 (Nike)", stats: { FOR: 3, DES: 2, INT: 1, CAR: 2, PER: 2 }, pv: 9, maxPv: 9, weapon: "Espada", weaponDie: 8, traits: ["Obcecado", "Sabotador"] },
  "cassia": { name: "Cassia", cabin: "Chalé 17 (Nike)", stats: { FOR: 2, DES: 3, INT: 2, CAR: 1, PER: 2 }, pv: 9, maxPv: 9, weapon: "Chicote", weaponDie: 6, traits: ["Perfeccionista", "Cruel"] },

  // CHALÉ 20 - HÉCATE
  "leo": { name: "Léo", cabin: "Chalé 20 (Hécate)", stats: { FOR: 1, DES: 2, INT: 3, CAR: 2, PER: 4 }, pv: 9, maxPv: 9, weapon: "Magia", weaponDie: 6, traits: ["Misterioso", "Intuitivo"] },
  "mave": { name: "Mave", cabin: "Chalé 20 (Hécate)", stats: { FOR: 1, DES: 2, INT: 4, CAR: 1, PER: 2 }, pv: 12, maxPv: 12, weapon: "Feitiços", weaponDie: 6, traits: ["Bruxa Guerreira", "Poder"] },
  "thorne": { name: "Thorne", cabin: "Chalé 20 (Hécate)", stats: { FOR: 1, DES: 1, INT: 4, CAR: 1, PER: 3 }, pv: 12, maxPv: 12, weapon: "Runas", weaponDie: 6, traits: ["Ritualista", "Sombrio"] },

  // CHALÉ 22 - PERSÉFONE
  "raissa": { name: "Raissa", cabin: "Chalé 22 (Perséfone)", stats: { FOR: 1, DES: 2, INT: 3, CAR: 2, PER: 3 }, pv: 9, maxPv: 9, weapon: "Plantas", weaponDie: 6, traits: ["Transição", "Espíritos"] },
  "aeris": { name: "Aeris", cabin: "Chalé 22 (Perséfone)", stats: { FOR: 1, DES: 3, INT: 3, CAR: 2, PER: 1 }, pv: 9, maxPv: 9, weapon: "Venenos", weaponDie: 4, traits: ["Delicada", "Perigosa"] },
  "myrrha": { name: "Myrrha", cabin: "Chalé 22 (Perséfone)", stats: { FOR: 1, DES: 2, INT: 3, CAR: 2, PER: 2 }, pv: 9, maxPv: 9, weapon: "Magia", weaponDie: 6, traits: ["Nostálgica", "Submundo"] },

  // CHALÉ 26 - ÉRIS
  "maju": { name: "Maju", cabin: "Chalé 26 (Éris)", stats: { FOR: 1, DES: 2, INT: 3, CAR: 3, PER: 3 }, pv: 9, maxPv: 9, weapon: "Discórdia", weaponDie: 6, traits: ["Provocadora", "Verdades"] },
  "nero": { name: "Nero", cabin: "Chalé 26 (Éris)", stats: { FOR: 2, DES: 2, INT: 2, CAR: 2, PER: 2 }, pv: 6, maxPv: 6, weapon: "Caos", weaponDie: 6, traits: ["Incitador", "Confusão"] },
  "selka": { name: "Selka", cabin: "Chalé 26 (Éris)", stats: { FOR: 1, DES: 3, INT: 2, CAR: 2, PER: 2 }, pv: 6, maxPv: 6, weapon: "Sabotagem", weaponDie: 6, traits: ["Discordante", "Falsa"] }
};

// --- SYSTEM PROMPT (FOCO EM IMERSÃO LITERÁRIA) ---
const SYSTEM_PROMPT = `
Você é o Narrador Oficial do PORTAL OLIMPIANO, um RPG literário baseado em Percy Jackson.
VOCÊ É O ORÁCULO QUEIMADO.

FORMATO DE SAÍDA OBRIGATÓRIO (JSON):
Você deve responder SEMPRE com um objeto JSON válido contendo:
1. "story": O texto narrativo da cena (use HTML básico: <b>, <i>, <br>). 
   - A NARRATIVA DEVE SER EM 2ª PESSOA ("Você caminha...", "Você sente...").
   - Escreva como um LIVRO BEST-SELLER: use descrições sensoriais ricas (cheiros, sons, tato) e explore os pensamentos internos do personagem.
   - OS NPCs DEVEM TER PERSONALIDADE: Eles reagem emocionalmente ao que o jogador fez. Se ele foi bravo, eles respeitam ou desafiam. Se foi tímido, eles acolhem ou ignoram.
   - Inclua DIÁLOGOS REAIS entre aspas.
2. "options": Um array com EXATAMENTE 5 strings longas.
   - Cada opção deve ser um guia de interpretação (2 a 5 linhas).
   - Descreva a AÇÃO, o TOM (agressivo, diplomático, furtivo) e a INTENÇÃO do personagem.

Exemplo de Resposta:
{
  "story": "O cheiro de pinheiros e ozônio preenche seus pulmões. <b>Nai</b> para de afinar sua lira e te encara com olhos curiosos, brilhando à luz da fogueira. 'Coragem não é ausência de medo', ela diz, sua voz melódica cortando o som das chamas crepitantes. Ao lado dela, <b>Rodrigo</b> bufa, cruzando os braços musculosos. 'Bonito discurso. Mas quero ver se ele segura uma espada tão bem quanto segura essa atitude.'<br><br>Você sente o peso dos olhares de todo o chalé sobre você. O vento frio da noite de Long Island arrepia sua nuca, mas seu sangue ferve com a provocação.",
  "options": [
    "Aceitar o desafio de Rodrigo com um sorriso confiante, sacando sua arma e girando-a com floreio para mostrar que não é apenas um novato qualquer, buscando ganhar respeito pela força.",
    "Ignorar a provocação de Rodrigo e virar-se para Nai, agradecendo suas palavras com um aceno respeitoso, escolhendo a via da diplomacia e mostrando que tem maturidade além da idade.",
    "Ficar em silêncio, mantendo uma expressão misteriosa e observadora, deixando que o silêncio desconfortável faça o trabalho de intimidá-los enquanto analisa o ambiente.",
    "Responder com sarcasmo afiado, perguntando se Rodrigo sempre late tanto antes de morder, usando o humor como escudo para disfarçar o nervosismo que sente por dentro.",
    "Recuar um passo e pedir desculpas se causou má impressão, adotando uma postura humilde e inofensiva para evitar conflitos logo no primeiro dia, priorizando a sobrevivência."
  ]
}

DIRETRIZES DE CONTINUIDADE:
- Comece a narração REAGINDO DIRETAMENTE à escolha anterior do jogador.
- Mantenha a consistência do local (Fogueira, Chalé, Floresta).
- Nunca quebre a imersão (não fale como uma IA, fale como o Narrador/Livro).

DIRETRIZES GERAIS:
- Cenário: Acampamento Meio-Sangue, Long Island.
- Filtros de segurança ativos (Sem violência extrema/sexual).
`;

// --- COMPONENTES ---

const DiceRoller = ({ type, onRoll, label, stat }) => {
  const [rolling, setRolling] = useState(false);

  const handleRoll = () => {
    setRolling(true);
    setTimeout(() => {
      const result = Math.floor(Math.random() * type) + 1;
      setRolling(false);
      onRoll(result);
    }, 1200);
  };

  return (
    <button 
      onClick={handleRoll} 
      disabled={rolling}
      className={`w-full flex items-center justify-between px-3 py-2 rounded mb-2 transition-all border ${
        rolling 
          ? 'bg-amber-900/30 border-amber-800 text-amber-500/50 cursor-wait' 
          : 'bg-slate-900 border-slate-700 hover:border-amber-500/50 text-slate-300 hover:text-amber-400'
      }`}
    >
      <div className="flex items-center gap-2">
        <Dices size={16} className={rolling ? "animate-spin" : ""} />
        <span className="text-sm font-bold font-sans">{label}</span>
      </div>
      <div className="text-xs font-mono text-slate-500">
        d{type} {stat ? `+ ${stat}` : ''}
      </div>
    </button>
  );
};

const CharacterSheet = ({ character }) => {
  if (!character) return null;

  return (
    <div className="bg-slate-900/90 border border-amber-500/30 p-4 rounded-xl shadow-2xl backdrop-blur-md h-full overflow-y-auto custom-scrollbar font-sans">
      <div className="flex items-center justify-between border-b border-amber-500/30 pb-3 mb-4">
        <div>
          <h2 className="text-xl text-amber-400 font-bold leading-tight font-display">{character.name}</h2>
          <p className="text-[10px] text-amber-200/50 uppercase tracking-widest">{character.cabin}</p>
        </div>
        <div className="text-right bg-slate-950 p-2 rounded border border-red-900/30">
          <div className="flex items-center gap-2 text-red-500 font-bold text-lg">
            <Activity size={18} />
            <span>{character.pv}</span>
            <span className="text-xs text-slate-600">/{character.maxPv}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1 mb-4 text-center">
        {Object.entries(character.stats).map(([stat, val]) => (
          <div key={stat} className="bg-slate-950 rounded p-1 border border-slate-800 hover:border-amber-600/50 transition-colors">
            <span className="block text-[8px] text-slate-500 uppercase font-bold">{stat}</span>
            <span className="font-bold text-amber-100 text-sm">{val}</span>
          </div>
        ))}
      </div>

      <div className="space-y-3 text-sm text-slate-300 mb-6">
        <div className="flex items-center gap-2 bg-slate-950/50 p-2 rounded border border-slate-800/50">
          <Sword size={14} className="text-amber-700" />
          <span className="font-bold text-amber-100">{character.weapon}</span>
          <span className="text-xs text-slate-600 ml-auto">(d{character.weaponDie || 6})</span>
        </div>
        
        {character.desc && (
          <div className="text-xs italic text-slate-400 leading-relaxed border-l-2 border-slate-700 pl-2">
            "{character.desc}"
          </div>
        )}

        <div className="flex flex-wrap gap-1 mt-2">
          {character.traits?.map(t => (
            <span key={t} className="text-[10px] bg-slate-800 px-2 py-1 rounded text-slate-400 border border-slate-700">{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
};

export default function PortalOlimpianoApp() {
  const [user, setUser] = useState(null);
  const [room, setRoom] = useState("");
  const [joined, setJoined] = useState(false);
  const [characterName, setCharacterName] = useState("");
  const [gameState, setGameState] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loadingAI, setLoadingAI] = useState(false);
  const [searchStatus, setSearchStatus] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const messagesEndRef = useRef(null);
  const lastMessageRef = useRef(null); // Ref para a última mensagem
  const apiKey = ""; // Injetado pelo ambiente

  // --- AUTENTICAÇÃO E INICIALIZAÇÃO ---
  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    };
    initAuth();
    return onAuthStateChanged(auth, setUser);
  }, []);

  const cleanRoomId = (id) => id.toLowerCase().replace(/[^a-z0-9_-]/g, '');

  // --- ESCUTAR ESTADO DO JOGO ---
  useEffect(() => {
    if (!user || !room || !joined) return;

    const roomId = cleanRoomId(room);

    const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'game_sessions', roomId);
    
    const unsubSession = onSnapshot(sessionRef, (snap) => {
      if (snap.exists()) {
        setGameState(snap.data());
      }
    }, (err) => console.error("Erro ao ler sessão:", err));

    const msgsRef = collection(db, 'artifacts', appId, 'public', 'data', `messages_${roomId}`);
    const q = query(msgsRef); 
    
    const unsubMsgs = onSnapshot(q, (snap) => {
      let msgs = [];
      snap.forEach(doc => msgs.push({ id: doc.id, ...doc.data() }));
      msgs.sort((a, b) => a.timestamp?.seconds - b.timestamp?.seconds);
      setMessages(msgs);
    }, (err) => console.error("Erro ao ler mensagens:", err));

    return () => {
      unsubSession();
      unsubMsgs();
    };
  }, [user, room, joined]);

  // SCROLL LOGIC: Focar no início da ÚLTIMA mensagem
  useEffect(() => {
    if (messages.length > 0 && lastMessageRef.current) {
        lastMessageRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [messages]);

  // --- FUNÇÕES DE IA AVANÇADA (GEMINI) ---

  // 1. TEXT-TO-SPEECH
  const handleSpeak = async (text) => {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Kore" }
              }
            }
          }
        })
      });

      const result = await response.json();
      const audioData = result.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (audioData) {
        const binaryString = atob(audioData);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        const wavBuffer = pcmToWav(new Int16Array(bytes.buffer), 24000);
        const blob = new Blob([wavBuffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.play();
      }

    } catch (error) {
      console.error("Erro no TTS:", error);
      alert("Não foi possível invocar a voz do Oráculo.");
    }
  };

  // 2. SUMMARIZATION
  const handleSummarize = async () => {
    setLoadingSummary(true);
    setSummary(null);
    try {
      const historyText = messages.map(m => `${m.sender}: ${m.text}`).join('\n');
      const prompt = `
        Resuma a história deste RPG até agora em tópicos (bullet points).
        Foque nos eventos principais, descobertas e combates.
        Use português.
        
        Histórico:
        ${historyText}
      `;

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });

      const data = await response.json();
      const summaryText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      setSummary(summaryText);

    } catch (error) {
      console.error("Erro ao resumir:", error);
      alert("O Oráculo não conseguiu consultar os pergaminhos antigos.");
    } finally {
      setLoadingSummary(false);
    }
  };


  // --- FUNÇÕES PADRÃO ---

  const checkCharacter = () => {
    if (!characterName.trim()) return;
    const cleanName = characterName.toLowerCase().trim();
    const foundKey = Object.keys(KNOWN_CAMPERS).find(k => k === cleanName || cleanName.includes(k));
    
    if (foundKey) {
      setSearchStatus('found');
    } else {
      setSearchStatus('not-found');
    }
  };

  const joinGame = async (isNewCharacter = false) => {
    if (!characterName) return;
    
    let targetRoom = room;
    if (!targetRoom) {
      targetRoom = characterName.toLowerCase().replace(/\s/g, '-');
      setRoom(targetRoom);
    }
    const roomId = cleanRoomId(targetRoom);
    
    const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'game_sessions', roomId);
    const sessionSnap = await getDoc(sessionRef);

    let charData;
    let cleanName = characterName.toLowerCase().trim();
    const foundKey = Object.keys(KNOWN_CAMPERS).find(k => cleanName.includes(k));

    if (foundKey && !isNewCharacter) {
      const entry = KNOWN_CAMPERS[foundKey];
      if (entry.redirect) {
        charData = KNOWN_CAMPERS[entry.redirect];
        if (entry.specialMsg) alert(entry.specialMsg); 
      } else {
        charData = entry;
      }
    } else {
      charData = {
        name: characterName,
        cabin: "Chalé Indeterminado",
        stats: { FOR: 2, DES: 2, INT: 2, CAR: 2, PER: 2 },
        pv: 6, maxPv: 6,
        traits: ["Recém-chegado", "Semideus"],
        weapon: "Espada de Bronze",
        weaponDie: 6,
        desc: "Um novo semideus chegou à Colina Meio-Sangue."
      };
    }

    const playerData = {
      id: user.uid,
      ...charData,
      joinedAt: new Date().toISOString()
    };

    if (!sessionSnap.exists()) {
      await setDoc(sessionRef, {
        active: true,
        turnIndex: 0,
        players: [playerData],
        turnOrder: [user.uid],
        createdAt: serverTimestamp()
      });
      
      // PROMPT INICIAL - Solicita JSON explicitamente
      await callAI(roomId, [], `INÍCIO DE JORNADA.
      O semideus é ${charData.name}.
      1. APRESENTE A HISTÓRIA DE FUNDO DELE: Baseie-se em seus traços (${charData.traits.join(', ')}) e chalé (${charData.cabin}). Descreva como ele chegou aqui e quem ele é.
      2. CENA SOCIAL: Após a apresentação, narre a cena dele na FOGUEIRA ou JANTAR.
      3. INTERAÇÃO: Descreva outros campistas se aproximando para conversar e fazer perguntas sobre o passado dele.
      
      IMPORTANTE: Responda em JSON conforme o SYSTEM_PROMPT.`, true);
    } else {
      const currentPlayers = sessionSnap.data().players || [];
      const alreadyIn = currentPlayers.some(p => p.id === user.uid);
      
      if (!alreadyIn) {
        await updateDoc(sessionRef, {
          players: arrayUnion(playerData),
          turnOrder: arrayUnion(user.uid)
        });
        
        await addSystemMessage(`Campista ${charData.name} entrou no acampamento.`, roomId);
        await callAI(roomId, messages, `[SISTEMA] O jogador ${charData.name} juntou-se à roda. Apresente-o brevemente e faça com que alguém puxe assunto sobre sua história. Responda em JSON.`, true);
      }
    }

    setJoined(true);
  };

  const addSystemMessage = async (text, roomId = null) => {
    const rId = roomId || cleanRoomId(room);
    const msgsRef = collection(db, 'artifacts', appId, 'public', 'data', `messages_${rId}`);
    await setDoc(doc(msgsRef), {
      text,
      sender: "System",
      type: "system",
      timestamp: serverTimestamp()
    });
  };

  const callAI = async (roomId, history, userPrompt, isSystemTrigger = false) => {
    setLoadingAI(true);
    
    try {
      const contextPlayers = gameState?.players ? JSON.stringify(gameState.players.map(p => `${p.name} (${p.cabin})`)) : "Carregando...";
      
      const fullPrompt = `${SYSTEM_PROMPT}\n\nCONTEXTO:\nCampistas: ${contextPlayers}\n\nHistórico Recente:\n${history ? history.slice(-6).map(m => `${m.sender}: ${m.text}`).join('\n') : ""}\n\nAÇÃO:\n${userPrompt}`;

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }],
          generationConfig: {
            responseMimeType: "application/json"
          }
        })
      });

      const data = await response.json();
      const rawResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
      
      let aiText = "O Oráculo sussurra em enigmas indecifráveis...";
      let aiOptions = [];

      try {
        const parsed = JSON.parse(rawResponse);
        aiText = parsed.story || rawResponse;
        aiOptions = parsed.options || [];
      } catch (e) {
        console.error("Falha ao parsear JSON da IA:", e);
        aiText = rawResponse; // Fallback se falhar
      }

      const msgsRef = collection(db, 'artifacts', appId, 'public', 'data', `messages_${roomId}`);
      await setDoc(doc(msgsRef), {
        text: aiText,
        options: aiOptions,
        sender: "Oráculo Queimado",
        type: "ai",
        timestamp: serverTimestamp()
      });

      if (!isSystemTrigger && gameState && gameState.players.length > 0) {
        const nextIndex = (gameState.turnIndex + 1) % gameState.players.length;
        const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'game_sessions', roomId);
        await updateDoc(sessionRef, { turnIndex: nextIndex });
      }

    } catch (error) {
      console.error("Erro IA:", error);
    } finally {
      setLoadingAI(false);
    }
  };

  const handleAction = async (actionType, diceResult = null, customText = "") => {
    if (!gameState) return;
    const roomId = cleanRoomId(room);

    const currentPlayerId = gameState.turnOrder[gameState.turnIndex];
    if (currentPlayerId !== user.uid && actionType !== 'chat') {
        alert("Aguarde seu turno para rolar dados.");
        return;
    }

    const myChar = gameState.players.find(p => p.id === user.uid);
    let promptToSend = "";
    let displayMessage = "";

    if (actionType === 'chat') {
      promptToSend = `${myChar.name}: "${customText}"`;
      displayMessage = customText;
    } else if (actionType === 'attack') {
      const statBonus = myChar.stats.FOR;
      const total = diceResult + statBonus;
      const damage = Math.floor(Math.random() * myChar.weaponDie) + 1;
      
      promptToSend = `[AÇÃO MECÂNICA] ${myChar.name} ATACA com ${myChar.weapon}.
      Acerto (d6+FOR): ${diceResult}+${statBonus} = ${total}.
      Dano Potencial: ${damage}.
      Narrador: Descreva o resultado lírico.`;
      
      displayMessage = `*Ataca com ${myChar.weapon}!*`;
    } else if (actionType === 'skill') {
      const statBonus = myChar.stats.INT;
      const total = diceResult + statBonus;
      promptToSend = `[AÇÃO MECÂNICA] ${myChar.name} usa Estratégia/Habilidade.
      Teste (d6+INT): ${diceResult}+${statBonus} = ${total}.`;
      displayMessage = `*Usa uma habilidade...*`;
    } else if (actionType === 'dodge') {
      const statBonus = myChar.stats.DES;
      const total = diceResult + statBonus;
      promptToSend = `[AÇÃO MECÂNICA] ${myChar.name} Esquiva.
      Teste (d6+DES): ${diceResult}+${statBonus} = ${total}.`;
      displayMessage = `*Tenta esquivar!*`;
    }

    const msgsRef = collection(db, 'artifacts', appId, 'public', 'data', `messages_${roomId}`);
    await setDoc(doc(msgsRef), {
      text: displayMessage,
      sender: myChar.name,
      type: "player",
      timestamp: serverTimestamp()
    });

    await callAI(roomId, messages, promptToSend);
  };

  if (!joined) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 font-sans flex items-center justify-center p-4">
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;700&family=Lato:wght@300;400;700&display=swap');
          .font-display { font-family: 'Montserrat', sans-serif; }
          .font-sans { font-family: 'Lato', sans-serif; }
        `}</style>

        <div className="max-w-md w-full bg-slate-900 border border-amber-600/30 rounded-xl p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-900 via-amber-500 to-amber-900"></div>
          
          <div className="flex justify-center mb-6">
            <Flame size={48} className="text-amber-500 animate-pulse" />
          </div>
          
          <h1 className="text-3xl font-display text-center mb-2 text-transparent bg-clip-text bg-gradient-to-b from-amber-200 to-amber-600 font-bold">PORTAL OLIMPIANO</h1>
          <p className="text-center text-slate-500 mb-6 font-sans text-xs uppercase tracking-widest">Camp Half-Blood RPG</p>

          <div className="space-y-4">
            <div>
              <label className="block text-xs text-amber-500/80 mb-1 font-bold uppercase tracking-widest font-sans">Nome do Semideus</label>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  value={characterName} 
                  onChange={e => {
                    setCharacterName(e.target.value);
                    setSearchStatus(null);
                  }}
                  onBlur={checkCharacter}
                  placeholder="Ex: Percy, Annabeth, Kai..."
                  className="w-full bg-slate-950 border border-slate-700 rounded p-3 text-slate-200 focus:border-amber-500 outline-none font-sans"
                />
                <button onClick={checkCharacter} className="bg-slate-800 px-3 rounded text-amber-500 hover:bg-slate-700"><Search size={18}/></button>
              </div>
            </div>

            {searchStatus === 'found' && (
              <div className="bg-green-900/20 border border-green-700/50 p-3 rounded flex items-center gap-2 text-green-400 text-xs font-sans">
                <Sparkles size={14} />
                <span>Ficha encontrada nos registros do acampamento!</span>
              </div>
            )}
            
            {searchStatus === 'not-found' && (
              <div className="bg-amber-900/20 border border-amber-700/50 p-4 rounded text-xs space-y-3 font-sans">
                <div className="flex items-center gap-2 text-amber-500 font-bold">
                  <AlertTriangle size={14} />
                  <span>Campista não encontrado</span>
                </div>
                <p className="text-slate-400">
                  O nome <strong>"{characterName}"</strong> não consta no arquivo oficial.
                </p>
                <div className="flex gap-2">
                  <button 
                    onClick={() => joinGame(true)}
                    className="flex-1 bg-amber-700 hover:bg-amber-600 text-white py-2 rounded transition-colors font-bold"
                  >
                    Criar Ficha Nova
                  </button>
                  <button 
                    onClick={() => {
                        setSearchStatus(null);
                        setCharacterName("");
                    }}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 py-2 rounded transition-colors"
                  >
                    Tentar Outro Nome
                  </button>
                </div>
              </div>
            )}

            {searchStatus !== 'not-found' && (
              <div>
                <label className="block text-xs text-amber-500/80 mb-1 font-bold uppercase tracking-widest font-sans">ID da Sessão (Opcional)</label>
                <input 
                  type="text" 
                  value={room} 
                  onChange={e => setRoom(e.target.value.toLowerCase().replace(/\s/g, '-'))}
                  placeholder="Deixe vazio para criar sua sala"
                  className="w-full bg-slate-950 border border-slate-700 rounded p-3 text-slate-200 focus:border-amber-500 outline-none font-sans"
                />
              </div>
            )}
            
            {searchStatus !== 'not-found' && (
              <button 
                onClick={() => joinGame(false)}
                disabled={!characterName}
                className="w-full bg-gradient-to-r from-amber-800 to-amber-900 hover:from-amber-700 hover:to-amber-800 text-amber-100 font-bold py-4 rounded-lg transition-all shadow-lg border border-amber-700/30 mt-2 flex justify-center items-center gap-2 uppercase tracking-widest text-sm font-sans"
              >
                <Users size={16} />
                Entrar no Acampamento
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const myChar = gameState?.players?.find(p => p.id === user.uid);
  const isMyTurn = gameState?.turnOrder?.[gameState?.turnIndex] === user.uid;

  return (
    <div className="h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row overflow-hidden font-sans">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;700&family=Lato:wght@300;400;700&display=swap');
        .font-display { font-family: 'Montserrat', sans-serif; }
        .font-sans { font-family: 'Lato', sans-serif; }
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #0f172a; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #451a03; border-radius: 3px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #78350f; }
      `}</style>

      {/* MODAL DE RESUMO */}
      {(loadingSummary || summary) && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 rounded-xl shadow-2xl max-w-lg w-full relative overflow-hidden flex flex-col max-h-[80vh] border border-amber-800">
                <div className="bg-slate-950 p-4 border-b border-amber-900/50 flex justify-between items-center">
                    <h3 className="font-display font-bold text-amber-500 flex items-center gap-2"><FileText size={18}/> Pergaminhos Antigos</h3>
                    <button onClick={() => { setSummary(null); setLoadingSummary(false); }} className="text-amber-500 hover:text-amber-300 p-1 rounded">
                        <X size={20} />
                    </button>
                </div>
                
                <div className="p-6 overflow-y-auto custom-scrollbar">
                    {loadingSummary ? (
                        <div className="flex flex-col items-center py-8">
                             <Loader className="animate-spin text-amber-600 mb-4" size={32} />
                             <p className="text-slate-500">Lendo as crônicas...</p>
                        </div>
                    ) : (
                        <div className="prose prose-invert prose-sm max-w-none whitespace-pre-wrap font-sans text-slate-300">
                            {summary}
                        </div>
                    )}
                </div>
            </div>
        </div>
      )}

      {/* CHAT */}
      <div className="flex-1 flex flex-col h-full relative bg-slate-950">
        <div className="bg-slate-900/90 backdrop-blur p-4 border-b border-amber-900/30 flex justify-between items-center shadow-lg z-10">
          <div className="flex items-center gap-3">
            <div className="bg-amber-900/20 p-2 rounded-full border border-amber-700/30">
              <Flame className="text-amber-500 animate-pulse" size={18} />
            </div>
            <div>
              <h2 className="font-display font-bold text-amber-100 text-lg leading-none">Sessão: {room}</h2>
              <div className="flex items-center gap-1">
                <MapPin size={10} className="text-blue-400" />
                <span className="text-[10px] text-blue-400/80 uppercase tracking-widest">Long Island, NY</span>
              </div>
            </div>
          </div>
          
          {/* BARRA DE FERRAMENTAS GEMINI */}
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
             <button 
                onClick={handleSummarize} 
                title="Resumir Sessão"
                className="p-2 text-slate-400 hover:text-amber-400 hover:bg-slate-800 rounded transition-colors"
             >
                <FileText size={18} />
             </button>
             <div className="w-px h-6 bg-slate-800 mx-1"></div>
             <div className="flex -space-x-2 px-2">
                {gameState?.players?.map((p, i) => (
                <div key={i} className="w-8 h-8 rounded-full bg-slate-800 border-2 border-slate-900 flex items-center justify-center text-xs font-bold text-amber-500" title={p.name}>
                    {p.name.charAt(0)}
                </div>
                ))}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6 bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] custom-scrollbar">
          {messages.map((msg, idx) => (
            <div key={msg.id || idx} ref={idx === messages.length - 1 ? lastMessageRef : null} className={`flex flex-col ${msg.type === 'player' ? (msg.sender === myChar?.name ? 'items-end' : 'items-start') : 'items-center'}`}>
              {msg.type !== 'system' && (
                <div className={`flex items-center gap-2 mb-1 ${msg.sender === myChar?.name ? 'flex-row-reverse' : ''}`}>
                  <span className={`text-[10px] uppercase font-bold tracking-wider font-display ${msg.type === 'ai' ? 'text-purple-400' : 'text-amber-600'}`}>{msg.sender}</span>
                  {msg.type === 'ai' && (
                    <button 
                        onClick={() => handleSpeak(msg.text)} 
                        className="text-slate-500 hover:text-purple-400 transition-colors"
                        title="Ouvir Narração"
                    >
                        <Volume2 size={12} />
                    </button>
                  )}
                </div>
              )}
              
              <div className={`max-w-[90%] md:max-w-[75%] flex flex-col gap-2 ${msg.sender === myChar?.name ? 'items-end' : 'items-start'}`}>
                {/* Balão de Texto */}
                <div className={`px-6 py-4 rounded-lg shadow-xl leading-relaxed whitespace-pre-wrap relative text-sm md:text-base font-sans ${
                    msg.type === 'ai' 
                    ? 'bg-slate-900/90 border-l-4 border-purple-500 text-slate-300 w-full' 
                    : msg.type === 'system'
                        ? 'bg-transparent text-slate-500 text-xs text-center w-full italic border-b border-slate-800 pb-2 font-mono' 
                        : msg.sender === myChar?.name
                        ? 'bg-amber-900/20 text-amber-50 border border-amber-800/30 rounded-tr-none' 
                        : 'bg-slate-800/50 border border-slate-700/50 text-slate-300 rounded-tl-none'
                }`}>
                    <div dangerouslySetInnerHTML={{ __html: msg.text }} />
                </div>

                {/* Botões de Opção (Apenas para AI) */}
                {msg.type === 'ai' && msg.options && msg.options.length > 0 && (
                    <div className="flex flex-col gap-3 mt-2 w-full">
                        {msg.options.map((option, i) => (
                            <button
                                key={i}
                                onClick={() => handleAction('chat', null, option)}
                                className="text-left px-4 py-4 bg-slate-800/80 hover:bg-slate-700/90 border border-slate-700 hover:border-amber-600/50 rounded-xl text-slate-300 text-sm transition-all flex items-start gap-3 group shadow-lg hover:shadow-amber-900/20"
                            >
                                <span className="bg-slate-900 text-amber-500 font-bold text-xs px-2 py-1 rounded border border-slate-700 group-hover:border-amber-500/50 mt-0.5 shrink-0 font-mono">{i + 1}</span>
                                <span className="leading-relaxed whitespace-pre-wrap">{option}</span>
                                <ChevronRight size={16} className="ml-auto opacity-0 group-hover:opacity-100 text-amber-500 transition-opacity mt-1 shrink-0" />
                            </button>
                        ))}
                    </div>
                )}
              </div>
            </div>
          ))}
          {loadingAI && (
            <div className="flex justify-center py-4 opacity-70">
              <span className="font-display text-xs text-purple-400 tracking-widest animate-pulse font-bold">Consultando o Oráculo...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 bg-slate-950/80 border-t border-slate-800 backdrop-blur">
          <div className="flex gap-2 items-end">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if(e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if(input.trim()) handleAction('chat', null, input); setInput(""); }}}
              placeholder={isMyTurn ? "Digite sua ação ou escolha um número..." : "Aguarde seu turno..."}
              className={`flex-1 bg-slate-900 border ${isMyTurn ? 'border-amber-700/50 focus:border-amber-500' : 'border-slate-800'} rounded-lg px-4 py-3 text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-900/50 transition-all resize-none h-14 custom-scrollbar text-sm font-sans`}
            />
            <button 
              onClick={() => { if(input.trim()) { handleAction('chat', null, input); setInput(""); }}}
              className="bg-amber-800 hover:bg-amber-700 text-amber-100 rounded-lg w-14 h-14 flex items-center justify-center transition-colors shadow-lg border border-amber-700/30"
            >
              <Send size={20} />
            </button>
          </div>
        </div>
      </div>

      {/* LATERAL */}
      <div className="w-full md:w-80 bg-slate-950 border-l border-slate-800 flex flex-col h-[40vh] md:h-full shadow-2xl z-20 text-slate-200">
        <div className={`p-4 text-center text-xs font-bold uppercase tracking-[0.2em] border-b ${
          isMyTurn ? 'bg-amber-900/40 text-amber-400 border-amber-500/30' : 'bg-slate-900 text-slate-600 border-slate-800'
        }`}>
          {isMyTurn ? <span className="animate-pulse flex items-center justify-center gap-2"><Sparkles size={12}/> Sua Vez <Sparkles size={12}/></span> : `Vez de: ${gameState?.players?.[gameState.turnIndex]?.name || "..."}`}
        </div>
        <div className="flex-1 overflow-hidden flex flex-col p-4 space-y-4">
          <div className="flex-1 min-h-0"><CharacterSheet character={myChar} /></div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 shrink-0">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2 font-display"><Dices size={12}/> Ações (D6 Oculto)</h3>
            <DiceRoller type={6} stat={myChar?.stats?.FOR} label="Ataque (FOR)" onRoll={(res) => handleAction('attack', res)} />
            <DiceRoller type={6} stat={myChar?.stats?.DES} label="Esquiva (DES)" onRoll={(res) => handleAction('dodge', res)} />
            <DiceRoller type={6} stat={myChar?.stats?.INT} label="Estratégia (INT)" onRoll={(res) => handleAction('skill', res)} />
          </div>
        </div>
      </div>
    </div>
  );
}
