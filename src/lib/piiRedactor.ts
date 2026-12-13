/**
 * Deterministic Italian & EU PII Redactor for AI / Moderation APIs (Quantaly v3.1)
 *
 * Legal Basis:
 * - Art. 5(1)(c) GDPR (Minimizzazione dei dati) & Art. 25 GDPR (Privacy by Design)
 * - Linee Guida MIM per l'IA nelle Istituzioni Scolastiche (Agosto 2025, Par. 3.2:
 *   "prompt privi di dati personali identificativi di studenti o docenti")
 * - Linee Guida AgID per l'adozione di IA nella PA (9 novembre 2026, Cap. 10)
 */

export interface PiiRedactionResult {
  redacted: string;
  redactedCount: number;
  categories: string[];
}

interface RedactionRule {
  category: string;
  pattern: RegExp;
  replacement: string;
}

const PII_RULES: RedactionRule[] = [
  // Email addresses
  {
    category: 'email',
    pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    replacement: '[EMAIL_OSCURATA]',
  },
  // Italian Codice Fiscale (16 alphanumeric standard format)
  {
    category: 'codice_fiscale',
    pattern: /\b[A-Z]{6}\d{2}[ABCDEHLMPRST]\d{2}[A-Z]\d{3}[A-Z]\b/gi,
    replacement: '[CF_OSCURATO]',
  },
  // IBAN (IT & EU)
  {
    category: 'iban',
    pattern: /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g,
    replacement: '[IBAN_OSCURATO]',
  },
  // Italian & international phone numbers (mobile/landline)
  {
    category: 'telefono',
    pattern: /(?:\+39|0039)?\s?(?:3\d{2}|0\d{1,3})[\s.-]?\d{3}[\s.-]?\d{3,4}\b/g,
    replacement: '[TELEFONO_OSCURATO]',
  },
  // Credit/debit card sequences (13-19 digits with optional spaces/dashes)
  {
    category: 'carta_pagamento',
    pattern: /\b(?:\d[ -]*?){13,19}\b/g,
    replacement: '[NUMERO_OSCURATO]',
  },
  // IPv4 addresses
  {
    category: 'indirizzo_ip',
    pattern: /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g,
    replacement: '[IP_OSCURATO]',
  },
  // Italian street addresses (Via / Viale / Piazza / Corso + name + civic number)
  {
    category: 'indirizzo',
    pattern:
      /\b(?:via|viale|piazza|corso|largo|vicolo)\s+[A-ZÀ-Ý][a-zà-ÿ']+(?:\s+[A-ZÀ-Ý]?[a-zà-ÿ']+){0,3},?\s*(?:n\.?\s*)?\d{1,4}[a-z]?\b/gi,
    replacement: '[INDIRIZZO_OSCURATO]',
  },
  // Explicit self-introduction of full name in student prompts ("mi chiamo Mario Rossi", "sono Giulia Bianchi")
  {
    category: 'nominativo',
    pattern:
      /\b(mi chiamo|sono lo studente|sono la studentessa|il mio nome è|studente)\s+([A-ZÀ-Ý][a-zà-ÿ']+\s+[A-ZÀ-Ý][a-zà-ÿ']+)\b/g,
    replacement: '$1 [STUDENTE_ANONIMIZZATO]',
  },
];

/**
 * Strips direct personal identifiers BEFORE any prompt or message is forwarded
 * to an external LLM provider (e.g. NVIDIA NIM / DeepSeek).
 */
export function redactPiiForAi(input: string): PiiRedactionResult {
  let output = input;
  let totalCount = 0;
  const matchedCategories = new Set<string>();

  for (const rule of PII_RULES) {
    const matches = output.match(rule.pattern);
    if (matches && matches.length > 0) {
      totalCount += matches.length;
      matchedCategories.add(rule.category);
      output = output.replace(rule.pattern, rule.replacement);
    }
  }

  return {
    redacted: output,
    redactedCount: totalCount,
    categories: Array.from(matchedCategories),
  };
}
