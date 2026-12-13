/**
 * Quantaly Deterministic Symbolic Math Verifier (v3.0)
 * Safe, zero-eval recursive-descent mathematical expression evaluator & equation verifier.
 * Guarantees 0% LLM arithmetic hallucination and produces a Proof-of-Reasoning summary.
 */

export interface MathVerificationResult {
  valid: boolean;
  expression: string;
  computedValue?: number;
  equationCheck?: {
    lhs: number;
    rhs: number;
    isTrue: boolean;
    tolerance: number;
  };
  steps: string[];
  error?: string;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: string }
  | { type: 'fn'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

const ALLOWED_FUNCTIONS = new Set(['sqrt', 'abs', 'sin', 'cos', 'tan', 'ln', 'log']);

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr
    .replace(/,/g, '.')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');

  if (s.length === 0 || s.length > 160) {
    throw new Error('Espressione matematica vuota o troppo lunga.');
  }

  while (i < s.length) {
    const ch = s[i];

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < s.length && /[0-9.]/.test(s[i])) {
        numStr += s[i];
        i += 1;
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error(`Numero non valido: ${numStr}`);
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < s.length && /[a-zA-Z]/.test(s[i])) {
        ident += s[i].toLowerCase();
        i += 1;
      }
      if (ident === 'pi') {
        tokens.push({ type: 'num', value: Math.PI });
      } else if (ident === 'e') {
        tokens.push({ type: 'num', value: Math.E });
      } else if (ALLOWED_FUNCTIONS.has(ident)) {
        tokens.push({ type: 'fn', value: ident });
      } else {
        throw new Error(`Simbolo non supportato nel valutatore numerico: ${ident}`);
      }
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    throw new Error(`Carattere non consentito: ${ch}`);
  }

  return tokens;
}

class RecursiveDescentParser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): number {
    const result = this.parseExpression();
    if (this.pos < this.tokens.length) {
      throw new Error('Token inatteso nell’espressione.');
    }
    if (!Number.isFinite(result)) {
      throw new Error('Risultato non finito (es. divisione per zero).');
    }
    return result;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private parseExpression(): number {
    let left = this.parseTerm();
    while (this.peek()?.type === 'op' && (this.peek() as { value: string }).value.match(/^[+-]$/)) {
      const op = (this.consume() as { type: 'op'; value: string }).value;
      const right = this.parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private parseTerm(): number {
    let left = this.parsePower();
    while (this.peek()?.type === 'op' && (this.peek() as { value: string }).value.match(/^[*/]$/)) {
      const op = (this.consume() as { type: 'op'; value: string }).value;
      const right = this.parsePower();
      if (op === '/' && right === 0) throw new Error('Divisione per zero.');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  private parsePower(): number {
    const base = this.parseUnary();
    if (this.peek()?.type === 'op' && (this.peek() as { value: string }).value === '^') {
      this.consume();
      const exp = this.parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  private parseUnary(): number {
    const tok = this.peek();
    if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      this.consume();
      const val = this.parseUnary();
      return tok.value === '-' ? -val : val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const tok = this.peek();
    if (!tok) throw new Error('Espressione incompleta.');

    if (tok.type === 'num') {
      this.consume();
      return tok.value;
    }

    if (tok.type === 'fn') {
      this.consume();
      if (this.peek()?.type !== 'lparen') {
        throw new Error(`Parentesi richiesta dopo la funzione ${tok.value}(...)`);
      }
      this.consume();
      const arg = this.parseExpression();
      if (this.peek()?.type !== 'rparen') {
        throw new Error('Parentesi chiusa mancante.');
      }
      this.consume();
      switch (tok.value) {
        case 'sqrt':
          if (arg < 0) throw new Error('Radice quadrata di numero negativo.');
          return Math.sqrt(arg);
        case 'abs':
          return Math.abs(arg);
        case 'sin':
          return Math.sin(arg);
        case 'cos':
          return Math.cos(arg);
        case 'tan':
          return Math.tan(arg);
        case 'ln':
          if (arg <= 0) throw new Error('Logaritmo naturale di valore <= 0.');
          return Math.log(arg);
        case 'log':
          if (arg <= 0) throw new Error('Logaritmo base 10 di valore <= 0.');
          return Math.log10(arg);
        default:
          throw new Error(`Funzione sconosciuta: ${tok.value}`);
      }
    }

    if (tok.type === 'lparen') {
      this.consume();
      const val = this.parseExpression();
      if (this.peek()?.type !== 'rparen') {
        throw new Error('Parentesi chiusa mancante.');
      }
      this.consume();
      return val;
    }

    throw new Error('Sintassi matematica non valida.');
  }
}

export function evaluateSafeMath(expr: string): number {
  const tokens = tokenize(expr);
  return new RecursiveDescentParser(tokens).parse();
}

/**
 * Deterministically evaluates an arithmetic/scientific expression OR verifies an equality (`LHS = RHS`).
 */
export function verifyMathExpression(rawInput: string): MathVerificationResult {
  const cleaned = rawInput.trim();
  const steps: string[] = [];

  try {
    if (cleaned.includes('=')) {
      const parts = cleaned.split('=');
      if (parts.length !== 2) {
        return {
          valid: false,
          expression: cleaned,
          steps: [],
          error: 'Inserisci una sola uguaglianza (es. 2*(3+4) = 14).',
        };
      }
      const lhs = Number(evaluateSafeMath(parts[0]).toFixed(6));
      const rhs = Number(evaluateSafeMath(parts[1]).toFixed(6));
      const tolerance = 1e-4;
      const isTrue = Math.abs(lhs - rhs) <= tolerance;
      steps.push(`Valutazione membro sinistro (${parts[0].trim()}): ${lhs}`);
      steps.push(`Valutazione membro destro (${parts[1].trim()}): ${rhs}`);
      steps.push(
        isTrue
          ? 'Verifica deterministica superata: i due membri coincidono.'
          : `Discrepanza rilevata: differenza di ${Math.abs(lhs - rhs).toFixed(4)}.`
      );
      return {
        valid: true,
        expression: cleaned,
        computedValue: lhs,
        equationCheck: { lhs, rhs, isTrue, tolerance },
        steps,
      };
    }

    const value = Number(evaluateSafeMath(cleaned).toFixed(6));
    steps.push(`Parsing AST deterministico completato per "${cleaned}"`);
    steps.push(`Risultato esatto calcolato senza euristiche LLM: ${value}`);
    return {
      valid: true,
      expression: cleaned,
      computedValue: value,
      steps,
    };
  } catch (err: unknown) {
    return {
      valid: false,
      expression: cleaned,
      steps,
      error: err instanceof Error ? err.message : 'Espressione non valutabile.',
    };
  }
}

/**
 * Attempts to detect a standalone math expression inside a student prompt.
 */
export function detectMathExpressionInPrompt(prompt: string): string | null {
  const explicitMatch = /(?:calcola|verifica|risolvi|controlla)\s*:?\s*([0-9()+\-*/^.,=\s]+(?:sqrt|sin|cos|tan|ln|log|abs)?[0-9()+\-*/^.,=\s]*)/i.exec(
    prompt
  );
  if (explicitMatch && /[0-9]/.test(explicitMatch[1]) && /[+\-*/^=]/.test(explicitMatch[1])) {
    return explicitMatch[1].trim();
  }
  const pureExpr = prompt.trim();
  if (/^[0-9\s()+\-*/^.,=]+$/.test(pureExpr) && /[+\-*/^=]/.test(pureExpr)) {
    return pureExpr;
  }
  return null;
}
