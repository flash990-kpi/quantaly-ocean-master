/**
 * Branded Quantaly Italian HTML & plain-text email templates.
 * Used by /api/auth/email to completely replace Firebase Console's restricted default templates.
 */

export type AuthEmailKind = 'verifyEmail' | 'resetPassword' | 'changeEmail';

interface TemplateInput {
  kind: AuthEmailKind;
  actionUrl: string;
  displayName?: string;
  targetEmail: string;
  appOrigin: string;
}

export interface RenderedAuthEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeDisplayName(name?: string): string {
  const cleaned = (name || '').trim().replace(/[\r\n\t]+/g, ' ').slice(0, 64);
  return cleaned || 'Studente';
}

export function renderQuantalyAuthEmail(input: TemplateInput): RenderedAuthEmail {
  const safeName = escapeHtml(sanitizeDisplayName(input.displayName));
  const safeUrl = escapeHtml(input.actionUrl);
  const safeEmail = escapeHtml(input.targetEmail);
  const logoUrl = escapeHtml(`${input.appOrigin.replace(/\/+$/, '')}/pwa-192.png`);

  let subject = '';
  let eyebrow = '';
  let headline = '';
  let lead = '';
  let ctaLabel = '';
  let footnote = '';

  if (input.kind === 'verifyEmail') {
    subject = 'Verifica il tuo indirizzo email su Quantaly';
    eyebrow = 'VERIFICA ACCOUNT';
    headline = `Ciao ${safeName}, conferma la tua email`;
    lead =
      'Clicca il pulsante qui sotto per confermare il tuo indirizzo email e attivare tutte le funzioni di sicurezza del tuo profilo Quantaly.';
    ctaLabel = 'Verifica indirizzo email';
    footnote =
      'Se non hai creato tu un account su Quantaly, puoi ignorare tranquillamente questa email.';
  } else if (input.kind === 'resetPassword') {
    subject = 'Reimposta la tua password Quantaly';
    eyebrow = 'SICUREZZA PASSWORD';
    headline = 'Richiesta di nuova password';
    lead = `Abbiamo ricevuto una richiesta per reimpostare la password associata all’account <strong>${safeEmail}</strong>. Clicca il pulsante qui sotto per sceglierne una nuova.`;
    ctaLabel = 'Scegli una nuova password';
    footnote =
      'Se non hai richiesto tu il cambio password, ignora questa email: la tua password attuale resterà invariata.';
  } else {
    subject = 'Conferma il nuovo indirizzo email su Quantaly';
    eyebrow = 'MODIFICA EMAIL';
    headline = `Conferma il nuovo indirizzo per ${safeName}`;
    lead = `Clicca il pulsante qui sotto per confermare <strong>${safeEmail}</strong> come nuovo indirizzo email del tuo account Quantaly.`;
    ctaLabel = 'Conferma nuovo indirizzo';
    footnote =
      'Se non hai richiesto tu questa modifica, ignora il messaggio: l’indirizzo precedente resterà attivo.';
  }

  const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#050507;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#E5E7EB;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050507;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#0B0C10;border:1px solid #1E2028;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 20px 28px;border-bottom:1px solid #1A1C23;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:12px;">
                    <img src="${logoUrl}" alt="Quantaly" width="36" height="36" style="display:block;border-radius:10px;border:1px solid #262934;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="font-size:16px;font-weight:700;color:#F5F5F7;letter-spacing:-0.02em;">Quantaly</div>
                    <div style="font-size:11px;font-weight:600;color:#FF6B2B;letter-spacing:0.12em;margin-top:2px;">${eyebrow}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.25;font-weight:700;color:#F5F5F7;">${headline}</h1>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#C7C7CC;">${lead}</p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                <tr>
                  <td style="border-radius:999px;background-color:#FF6B2B;">
                    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:999px;">
                      ${ctaLabel}
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 10px 0;font-size:12px;line-height:1.6;color:#8E8E93;">
                Se il pulsante non si apre, copia e incolla questo link nel browser:
              </p>
              <p style="margin:0 0 20px 0;font-size:11px;line-height:1.5;word-break:break-all;color:#9A9DA6;background-color:#050507;border:1px solid #1A1C23;border-radius:10px;padding:10px 12px;">
                ${safeUrl}
              </p>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#787B85;">${footnote}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;border-top:1px solid #1A1C23;font-size:11px;color:#6B6E77;">
              Quantaly · Piattaforma EdTech Adattiva · Zero pubblicità · GDPR &amp; Tutela Minori
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const plainLead = lead.replace(/<[^>]+>/g, '');
  const text = `${subject}\n\n${plainLead}\n\nApri il link di conferma:\n${input.actionUrl}\n\n${footnote}\n\n— Team Quantaly`;

  return { subject, html, text };
}
