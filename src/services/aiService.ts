import { getFirebaseAuthHeaders } from '@/lib/firebase';
import type { MathVerificationResult } from '@/lib/mathVerifier';

export interface AiCompletionParams {
  prompt: string;
  systemPrompt?: string;
  jsonMode?: boolean;
  mode?: 'standard' | 'socratic';
  mathExpression?: string;
  category?: string;
  temperature?: number;
}

export interface AiCompletionResult {
  text: string;
  source: string;
  verifiedMath?: MathVerificationResult;
  aiGenerated?: boolean;
  aiNotice?: string;
}

const DEFAULT_TASK_STEPS = [
  'Passo 1: Leggi il titolo e sintetizza il concetto in una frase',
  'Passo 2: Fai una pausa di 30 secondi con respirazione guidata',
  'Passo 3: Rispondi ai primi 2 quesiti chiave',
  'Passo 4: Sincronizza i risultati su Google Tasks',
];

const DEFAULT_AUDIO_CHUNKS = [
  'Blocco 1: Introduzione al concetto principale. Concentrati sulle parole chiave.',
  'Blocco 2: Scomposizione del problema in due parti uguali.',
  'Blocco 3: Sintesi finale ed esercitazione guidata.',
];

async function requestAi(params: AiCompletionParams): Promise<AiCompletionResult> {
  const authHeaders = await getFirebaseAuthHeaders();
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(`AI API error (${res.status})`);
  }
  return res.json();
}

function parseJsonSafely<T>(raw: unknown): T | null {
  if (typeof raw !== 'string') return (raw as T) ?? null;
  try {
    const cleaned = raw.replace(/```json|```/g, '').trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

export const aiService = {
  async socraticTutor(
    prompt: string,
    mathExpression?: string,
    category = 'Matematica'
  ): Promise<AiCompletionResult> {
    return requestAi({
      prompt,
      mode: 'socratic',
      mathExpression,
      category,
    });
  },

  async decomposeTask(taskTitle: string, category = 'Generale'): Promise<string[]> {
    try {
      const data = await requestAi({
        prompt: `Scomponi l'attività scolastica "${taskTitle}" in 4 micro-step chiari di massimo 15 parole per uno studente con BES/DSA per ridurre il carico cognitivo. Rispondi TASSATIVAMENTE in formato JSON con la chiave "steps" contenente un array di 4 stringhe.`,
        jsonMode: true,
        category,
      });
      const parsed = parseJsonSafely<{ steps?: unknown }>(data.text);
      if (parsed?.steps && Array.isArray(parsed.steps) && parsed.steps.length > 0) {
        return parsed.steps.map(String);
      }
      return DEFAULT_TASK_STEPS;
    } catch {
      return DEFAULT_TASK_STEPS;
    }
  },

  async generateAudioChunks(docContent: string): Promise<string[]> {
    try {
      const data = await requestAi({
        prompt: `Sulla base del seguente testo didattico, genera una guida audio sintetica suddivisa in 3 blocchi concettuali chiari per uno studente con dislessia/BES: "${docContent}". Rispondi con un JSON avente la chiave "chunks" contenente un array di 3 brevi spiegazioni testuali.`,
        jsonMode: true,
      });
      const parsed = parseJsonSafely<{ chunks?: unknown }>(data.text);
      if (parsed?.chunks && Array.isArray(parsed.chunks) && parsed.chunks.length > 0) {
        return parsed.chunks.map(String);
      }
      return DEFAULT_AUDIO_CHUNKS;
    } catch {
      return DEFAULT_AUDIO_CHUNKS;
    }
  },

  async summarizeLesson(transcriptionText: string): Promise<string> {
    try {
      const data = await requestAi({
        prompt: `Sintetizza in 3 punti chiave la trascrizione della lezione per uno studente con BES/DSA per evitare l'affaticamento da schermo: "${transcriptionText || 'Lezione di scienze sul metodo scientifico ed esperimenti'}"`,
      });
      return data.text || 'Sintesi completata con successo.';
    } catch {
      return 'Impossibile generare la sintesi in questo momento. Riprova tra poco.';
    }
  },

  async generateTypographyProfileName(): Promise<string> {
    try {
      const data = await requestAi({
        prompt:
          'Agisci come il motore di intelligenza artificiale di Quantaly per la neuro-divergenza. Genera un nome di profilo tipografico custom ed unico ottimizzato per la dislessia e la concentrazione visiva. Rispondi esclusivamente con un nome di massimo 3 parole.',
      });
      const candidate = data.text?.split('\n')[0]?.trim();
      if (!candidate || candidate.length > 48 || candidate.startsWith('[')) {
        return 'Dyslexia Clarity Pro';
      }
      return candidate;
    } catch {
      return 'Dyslexia Clarity Pro';
    }
  },
};
