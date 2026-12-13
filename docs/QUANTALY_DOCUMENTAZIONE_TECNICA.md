# QUANTALY v3.1 — Documentazione Tecnica, Architettura & Manuale di Ingegneria

> **Specifica ingegneristica completa (Build v3.1 Obsidian Precision · Vercel Production-Ready) per sviluppatori, architetti software, security engineer e DevOps.**  
> Ogni file, schema, collezione Firestore Enterprise, regola di sicurezza, algoritmo crittografico, endpoint REST, scope OAuth, pagina B2B2C e header HTTP documentato di seguito riflette **esattamente** l'implementazione verificata nel repository.

---

## Indice Tecnico

1. [Stack Tecnologico & Dipendenze Esatte](#1-stack-tecnologico--dipendenze-esatte)
2. [Configurazione Runtime, Next.js & Security Headers](#2-configurazione-runtime-nextjs--security-headers)
3. [Albero Completo del Repository (File Inventory)](#3-albero-completo-del-repository-file-inventory)
4. [Architettura Frontend, App Shell, Routing & Hydration Safety](#4-architettura-frontend-app-shell-routing--hydration-safety)
5. [Modello Dati TypeScript (`src/types/index.ts`)](#5-modello-dati-typescript-srctypesindexts)
6. [Architettura Firebase Auth & Firestore Schema Completo](#6-architettura-firebase-auth--firestore-schema-completo)
7. [Matrice di Sicurezza `firestore.rules` (RBAC, Validatori & Integrità)](#7-matrice-di-sicurezza-firestorerules-rbac-validatori--integrità)
8. [Integrazione Google Workspace OAuth 2.0 (14 Scopes & 9 REST Services)](#8-integrazione-google-workspace-oauth-20-14-scopes--9-rest-services)
9. [Specifiche Crittografiche Chat End-to-End (`src/lib/cryptoE2E.ts`)](#9-specifiche-crittografiche-chat-end-to-end-srclibcryptoe2ets)
10. [Contratti API Server-Side (`/api/*`)](#10-contratti-api-server-side-api)
11. [Governance Legale Globale & Autenticazione Admin Serverless-Safe](#11-governance-legale-globale--autenticazione-admin-serverless-safe)
12. [Motore BES/DSA Adattivo & Aurora Boreale GPU-Accelerated](#12-motore-besdsa-adattivo--aurora-boreale-gpu-accelerated)
13. [Architettura PWA Avanzata, Service Worker & Opt-In Update State Machine](#13-architettura-pwa-avanzata-service-worker--opt-in-update-state-machine)
14. [Motore Economico `$QNT`, Marketplace Atomico, Quiz & Quantaly Awards](#14-motore-economico-qnt-marketplace-atomico-quiz--quantaly-awards)
15. [Variabili d'Ambiente, Build, Lint & Guida Deploy (Vercel / Cloud Run / Firebase)](#15-variabili-dambiente-build-lint--guida-deploy-vercel--cloud-run--firebase)

---

## 1. Stack Tecnologico & Dipendenze Esatte

Fonte: `/package.json`

| Categoria | Libreria / Runtime | Versione | Ruolo Architetturale |
|---|---|---|---|
| **Core Framework** | `next` | `^15.1.8` (build `15.5.29`, App Router, `output: 'standalone'`) | SSR/RSC shell, client hydration, server-side API Route Handlers |
| **UI Library** | `react`, `react-dom` | `19.2.1` | Rendering reattivo, Hooks, Context API |
| **Linguaggio** | `typescript` | `^5` | Strict typing su modelli, servizi e payload API |
| **Styling** | `tailwindcss` + `tailwindcss-animate` + `postcss` | `3.4.1` | Utility-first styling, token Obsidian/Copper, animazioni CSS |
| **Backend-as-a-Service** | `firebase` | `^11.10.0` | Firebase Auth (Google + Email/Password) + Cloud Firestore real-time |
| **Validazione Schema** | `zod` | `^3.24.2` | Validazione runtime payload su `/api/ai`, `/api/moderation`, `/api/awards/wall`, `/api/legal/auth`, `/api/marketplace/buy` |
| **Icone & Primitivi UI** | `lucide-react`, `@radix-ui/*` | `0.475.0` | Iconografia coerente, accessibilità ARIA |
| **Motion & Grafici** | `framer-motion`, `recharts` | `11.0.0`, `2.15.1` | Transizioni fluide e visualizzazioni statistiche |
| **Form & Date** | `react-hook-form`, `date-fns` | `7.54.2`, `3.6.0` | Gestione form e formattazione date |
| **Client-Side LLM (opz.)** | `@mlc-ai/web-llm` | `0.2.73` | Supporto runtime modelli locali WebGPU |
| **Crittografia** | Web Crypto API (`crypto.subtle`) + Node `node:crypto` | Native Browser / Node | Client: ECDH P-256 + HKDF-SHA-256 + AES-256-GCM; Server: `scrypt` + `SHA-256` + `timingSafeEqual` |

---

## 2. Configurazione Runtime, Next.js & Security Headers

Fonte: `/next.config.ts`, `/vercel.json`, `/apphosting.yaml`

- **Build compatibile Vercel & Container**: `output: 'standalone'` è abilitato automaticamente fuori da Vercel (`process.env.VERCEL ? undefined : 'standalone'`) per supportare nativamente sia **Vercel Serverless/Edge (`regions: ["cdg1"]`, `maxDuration: 30` su AI/PDF/DPIA/Bootstrap)** sia Cloud Run / Docker.
- **HTTP Security Headers globali (`headers()` in `next.config.ts` e `vercel.json`)**:
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `Cross-Origin-Opener-Policy: same-origin-allow-popups` — necessario per i popup OAuth 2.0 di Firebase Auth / Google Workspace.
  - `X-Content-Type-Options: nosniff` — previene MIME-sniffing su asset e risposte API.
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(self), geolocation=()`
- **Porta dev**: `3000` (vincolo ambiente preview / iframe).
- **Configurazione Firebase**: caricata staticamente da `/firebase-applet-config.json` (progetto `gen-lang-client-0255772272`, database Cloud Firestore Enterprise dedicato `ai-studio-quantaly-6932ce6a-8b96-4b1b-99f9-fe2a8e62d264`, Realtime Database sigillato via `database.rules.json`).

---

## 3. Albero Completo del Repository (File Inventory)

```text
/
├── apphosting.yaml                  # Configurazione Firebase App Hosting
├── components.json                  # Configurazione UI primitives
├── .env.example                     # Template variabili d'ambiente (no secrets)
├── .eslintrc.json                   # Regole ESLint Next.js
├── firebase-applet-config.json      # Credenziali pubbliche Firebase + firestoreDatabaseId
├── firebase-blueprint.json          # Blueprint architetturale collezioni Firestore
├── firestore.rules                  # Regole di sicurezza Firestore deployate in produzione
├── metadata.json                    # Metadata applet AI Studio
├── next.config.ts                   # Config Next.js (standalone + COOP/nosniff headers)
├── package.json                     # Dipendenze e script npm
├── postcss.config.mjs               # Pipeline PostCSS
├── tailwind.config.ts               # Estensione tema Tailwind (font, palette, keyframes)
├── tsconfig.json                    # Config TypeScript strict + path alias `@/*`
├── vercel.json                      # Configurazione deploy Vercel
├── docs/
│   ├── QUANTALY_PRESENTAZIONE_CONSUMER.md
│   └── QUANTALY_DOCUMENTAZIONE_TECNICA.md
├── public/
│   ├── apple-touch-icon.png         # Icona iOS Home Screen (180x180 PNG)
│   ├── icon.svg                     # Logo vettoriale Quantaly
│   ├── manifest.json                # Web App Manifest PWA v2.6 + 4 App Shortcuts
│   ├── pwa-192.png                  # Icona PWA standard 192x192 PNG
│   ├── pwa-512.png                  # Icona PWA standard 512x512 PNG
│   ├── pwa-maskable-512.png         # Icona PWA maskable 512x512 PNG con safe-zone padding
│   └── sw.js                        # Unified Service Worker (`quantaly-pwa-v2.6`)
└── src/
    ├── app/
    │   ├── globals.css              # Design tokens, Google Fonts, engine CSS BES/DSA & Aurora
    │   ├── layout.tsx               # RootLayout: Metadata, Viewport, ToastProvider, PwaStatusLayer, CookieConsentBanner
    │   ├── page.tsx                 # Entry SPA autenticata (WelcomeScreen <-> AppShell)
    │   ├── not-found.tsx            # Pagina 404 personalizzata
    │   ├── demo/page.tsx            # Route demo
    │   ├── offline/page.tsx         # Pagina fallback PWA offline-ready
    │   ├── privacy/page.tsx         # Route pubblica standalone GDPR Privacy & Cookie Policy
    │   └── api/
    │       ├── ai/route.ts          # POST AI tutor / task decomposition / lesson summary
    │       ├── awards/wall/route.ts # GET quiz pool / POST server-side The Wall + anti-cheat
    │       ├── demo-notify/route.ts # POST trigger diagnostico notifica demo
    │       ├── legal/auth/route.ts  # GET status / POST scrypt hash-setup & timingSafeEqual verify
    │       ├── marketplace/buy/route.ts # POST validazione acquisto marketplace
    │       └── moderation/route.ts  # POST moderazione HITL AI + regex fallback
    ├── components/
    │   ├── auth/WelcomeScreen.tsx
    │   ├── layout/
    │   │   ├── AppHeader.tsx
    │   │   ├── AppShell.tsx
    │   │   ├── MobileBottomNav.tsx
    │   │   └── SidebarNav.tsx
    │   ├── legal/CookieConsentBanner.tsx
    │   ├── modals/
    │   │   ├── PublicProfileModal.tsx
    │   │   └── UserSearchModal.tsx
    │   ├── pwa/
    │   │   ├── PwaInstallButton.tsx
    │   │   └── PwaStatusLayer.tsx
    │   ├── ui/
    │   │   ├── AuroraBackdrop.tsx
    │   │   ├── ConfirmDialog.tsx
    │   │   └── WorkspaceConnectBanner.tsx
    │   └── features/
    │       ├── accessibility/AccessibilitySettingsView.tsx
    │       ├── awards/AwardsView.tsx
    │       ├── calendar/CalendarView.tsx
    │       ├── chat/EncryptedChatView.tsx
    │       ├── community/CommunityView.tsx
    │       ├── dashboard/DashboardView.tsx
    │       ├── forms/FormsView.tsx
    │       ├── legal/LegalPolicyView.tsx
    │       ├── marketplace/MarketplaceView.tsx
    │       ├── meet/MeetView.tsx
    │       ├── profile/ProfileSettings.tsx
    │       ├── quizzes/QuizzesView.tsx
    │       └── workspace/WorkspaceView.tsx
    ├── config/
    │   ├── defaults.ts              # Costanti default (`DEFAULT_NEURO_SETTINGS`, `DEFAULT_AURORA_SETTINGS`, `DEFAULT_SCHOOL`, `APP_LOGO_PATH`)
    │   └── navigation.ts            # Definizione 13 `AppTabId` e metadata sidebar/mobile nav
    ├── context/ToastContext.tsx     # Sistema toast non bloccante globale
    ├── hooks/
    │   ├── usePwa.ts                # Stato installazione, iOS detection, offline, opt-in SW update, Web Share
    │   └── useQuantalyApp.ts        # Orchestratore globale Auth, Firestore sync, Workspace OAuth, BES/DSA DOM bindings
    ├── lib/
    │   ├── cryptoE2E.ts             # Motore Web Crypto (ECDH P-256, HKDF-SHA-256, AES-256-GCM, QNT code, Fingerprint)
    │   ├── firebase.ts              # Init Firebase App/Auth/Firestore + 14 Google Workspace scopes + helper OAuth
    │   ├── notifications.ts         # Browser Notification API + SW `showNotification` + registrazione `/sw.js`
    │   ├── pdf.ts                   # Generatore PDF-1.4 Data URL fallback & trigger download
    │   ├── utils.ts                 # Utility `cn()` (`clsx` + `tailwind-merge`)
    │   └── workspaceService.ts      # 9 client REST tipizzati verso le API ufficiali Google Workspace
    ├── services/
    │   ├── aiService.ts             # Wrapper client verso `/api/ai` e `/api/moderation`
    │   ├── awardsService.ts         # Stanze Squad (`awards_rooms`) e classifica (`awards_leaderboard`)
    │   ├── communityService.ts      # Directory utenti & chat comunità moderata
    │   ├── encryptedChatService.ts  # Rubrica E2EE, lookup `user_codes`, stream `e2ee_chats` + cifratura/decifratura
    │   ├── ledgerService.ts         # Scrittura/lettura registro transazioni `$QNT`
    │   ├── legalService.ts          # Subscription real-time `legal_documents/privacy_cookie_policy` + auth `legal_config/admin_auth`
    │   ├── marketplaceService.ts    # Catalogo, pubblicazione PDF, acquisto atomico `runTransaction`
    │   ├── meetService.ts           # Creazione 3-tier Google Meet + sincronizzazione Firestore `meet_rooms`
    │   ├── quizService.ts           # CRUD e completamento `global_quizzes`
    │   └── userService.ts           # Bootstrap profilo, `user_codes` lock, update preferenze e saldo
    └── types/index.ts               # Tutte le interfacce e union types centralizzate
```

---

## 4. Architettura Frontend, App Shell, Routing & Hydration Safety

### Routing App Router
| Route | Tipo | Accesso | Scopo |
|---|---|---|---|
| `/` | SPA Client Shell | Pubblica (`WelcomeScreen`) → Autenticata (`AppShell`) | Applicazione principale con 13 viste controllate da stato `activeTab` + query param `?tab=<AppTabId>` (usato anche dagli App Shortcuts PWA). |
| `/privacy` | Pagina Standalone | Pubblica (senza login) | Espone `LegalPolicyView` in sola lettura pubblica (+ possibilità admin se autenticato), linkata dal footer, WelcomeScreen e CookieConsentBanner. |
| `/offline` | Pagina Fallback | Offline / Cached in SW | Schermata di cortesia con stato rete e pulsante retry servita da `/public/sw.js` quando una navigazione fallisce senza connettività. |
| `/demo` | Route dedicata | Pubblica | Vista dimostrativa isolata. |
| `/not-found` | Fallback 404 | Pubblica | Pagina 404 coerente con design system Obsidian. |

### 13 Tab Applicativi (`AppTabId`)
`dashboard` | `workspace` | `meet` | `calendar` | `forms` | `chat` | `community` | `accessibility` | `marketplace` | `quizzes` | `awards` | `profile` | `legal`

### Prevenzione Hydration Mismatch (SSR ↔ CSR)
In Next.js 15 + React 19 sono applicate tre garanzie strutturali verificate:
1. **Metadata gestiti solo via Next.js `Metadata` e `Viewport` API** in `src/app/layout.tsx` (nessun tag `<head>` manuale duplicato).
2. **Stato iniziale deterministico server-safe**: valori dipendenti dal browser come `workspaceConnected` (`useQuantalyApp.ts`), consenso cookie (`LegalPolicyView.tsx`, `CookieConsentBanner.tsx`) e preferenze locali Aurora (`AuroraBackdrop.tsx`) si inizializzano a valori deterministici lato SSR (`false` / `null` / `DEFAULT_AURORA_SETTINGS`) e si idratano esclusivamente dentro `useEffect`.
3. **Date timezone-pinned**: le date formattate nei componenti SSR/CSR come `LegalPolicyView` fissano esplicitamente `timeZone: 'Europe/Rome'` in `Intl.DateTimeFormat` / `toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', ... })` per prevenire discrepanze tra fuso orario server UTC e browser client.
4. **Nessun `setState` sincrono durante il render** di un componente fratello/genitore (tutti i side-effect di aggiornamento DOM e sincronizzazione stato vivono in `useEffect` o event handler).

---

## 5. Modello Dati TypeScript (`src/types/index.ts`)

Principali interfacce del dominio:
- **`UserProfile`**: `uid`, `email`, `displayName`, `photoURL`, `school`, `bio`, `qntTokens`, `permanentCode` (`QNT-XXXXXX`), `e2eePublicKeyJwk`, `neuroSettings`, `role`, `createdAt`, `updatedAt`.
- **`NeuroSettings`**:
  - `font`: `'default' | 'dyslexic' | 'lexend' | 'atkinson'`
  - `contrastMode`: `'glow-dark' | 'high-contrast' | 'sepia' | 'soft-cream' | 'monochrome'`
  - `colorOverlay`: `'none' | 'warm-cream' | 'soft-yellow' | 'calm-blue' | 'mint-green'`
  - `fontScale` (`90–135`), `letterSpacing` (`0–0.20`), `wordSpacing` (`0–0.40`), `lineHeight` (`1.3–2.4`)
  - `readingLineMask`, `highlightMirrorLetters`, `bionicReading`, `focusHighlight`, `reducedMotion`
  - `ttsRate` (`0.6–1.4`), `ttsPitch` (`0.8–1.2`)
  - `aurora`: `AuroraSettings` (`enabled`, `preset`: `'obsidian-copper' | 'arctic-teal' | 'midnight-violet' | 'forest-calm' | 'custom'`, `colorPrimary`, `colorSecondary`, `scale`: `60–160`, `intensity`: `10–100`)
- **`EncryptedMessage`**: `id`, `senderId`, `senderName`, `ciphertextB64`, `ivB64`, `senderPublicKeyJwk`, `algorithm` (`'ECDH-P256-AES-256-GCM'` | `'AES-256-GCM-PAIR'`), `createdAt`.
- **`MarketplaceItem`**, **`PurchaseRecord`**, **`TokenTransaction`**: entità del marketplace PDF e del ledger `$QNT`.
- **`LegalPolicyDocument`** & **`LegalCookieEntry`**: `privacyPolicy`, `cookiePolicy`, `controllerName`, `contactEmail`, `cookies[]`, `version`, `updatedAt`, `updatedBy`.

---

## 6. Architettura Firebase Auth & Firestore Schema Completo

Configurazione client in `src/lib/firebase.ts`:
- `getFirestore(app, firebaseConfig.firestoreDatabaseId)` (supporta sia database `(default)` sia database nominale provisionato in AI Studio).
- Autenticazione con `GoogleAuthProvider` (con 14 scope Workspace e `prompt: 'select_account'`) e `EmailAuthProvider`.

### Collezione & Sottocollezioni Firestore

| Path Firestore | Chiave Documento | Scopo & Campi Principali |
|---|---|---|
| `users/{uid}` | Firebase Auth UID | Profilo completo utente, saldo `qntTokens`, `permanentCode`, `e2eePublicKeyJwk`, `neuroSettings` (incluso `aurora`). |
| `users/{uid}/purchases/{itemId}` | ID risorsa Marketplace | Ricevuta di sblocco risorsa (`itemId`, `title`, `price`, `purchasedAt`). Impedisce doppi acquisti. |
| `users/{uid}/transactions/{txId}` | Auto-ID | Registro immutabile `$QNT` (`type`: `'credit' | 'debit'`, `amount`, `reason`, `category`, `createdAt`). |
| `users/{uid}/e2ee_contacts/{contactUid}` | UID del contatto | Rubrica contatti E2EE salvati (`contactUid`, `displayName`, `permanentCode`, `publicKeyJwk`, `addedAt`). |
| `user_codes/{code}` | `QNT-XXXXXX` | Indice pubblico di lookup immutabile codice permanente → `{ uid, code, displayName, publicKeyJwk, updatedAt }`. |
| `e2ee_chats/{pairId}/messages/{msgId}` | `pairId = [uidA, uidB].sort().join('__')` | Messaggi cifrati end-to-end (`ciphertextB64`, `ivB64`, `senderId`, `senderPublicKeyJwk`, `algorithm`, `createdAt`). Nessun plaintext! |
| `meet_rooms/{roomCode}` | Codice aula (`xxx-xxxx-xxx`) | Metadati stanza Google Meet (`code`, `title`, `meetUri`, `source`: `'meet-v2' | 'calendar-meet' | 'local'`, `hostUid`, `hostName`, `status`, `createdAt`). |
| `meet_rooms/{roomCode}/messages/{msgId}` | Auto-ID | Chat live moderata all'interno dell'Aula Virtuale. |
| `marketplace_items/{itemId}` | Auto-ID | Catalogo appunti (`title`, `subject`, `format`, `price`, `description`, `textContent`, `pdfDataUrl`, `pdfFileName`, `authorUid`, `authorName`, `salesCount`, `createdAt`). |
| `global_quizzes/{quizId}` | Auto-ID | Quiz della community (`title`, `subject`, `questions[]`, `authorUid`, `playsCount`, `createdAt`). |
| `awards_rooms/{code}` | Codice Squad | Stanze multiplayer/squad per Quantaly Awards. |
| `awards_leaderboard/{entryId}` | Auto-ID / UID | Classifica globale live di Quantaly Awards & The Wall. |
| `community_messages/{msgId}` | Auto-ID | Chat scolastica della community (moderata via `/api/moderation`). |
| `legal_documents/privacy_cookie_policy` | Singleton `privacy_cookie_policy` | Documento legale globale (Privacy Policy, Cookie Policy, tabella `cookies[]`, `version`, `updatedAt`, `updatedBy`). Letto pubblicamente via `onSnapshot`. |
| `legal_config/admin_auth` | Singleton `admin_auth` | Configurazione serverless-safe admin legale (`passwordHash`, `salt`, `authorizedEmails[]`, `updatedAt`, `updatedBy`). |

---

## 7. Matrice di Sicurezza `firestore.rules` (RBAC, Validatori & Integrità)

Le regole in `/firestore.rules` (verificate e deployate tramite `deploy_firebase`) applicano **default-deny**, principio del minimo privilegio e validazione stretta di schema:

| Risorsa | Lettura (`read`) | Scrittura (`create` / `update` / `delete`) | Garanzie Critiche |
|---|---|---|---|
| `users/{uid}` | Utenti autenticati (profilo pubblico) | Solo `request.auth.uid == uid` | Protezione PII e modifiche solo del proprietario; nessuna cancellazione accidentale non autorizzata. |
| `users/{uid}/purchases/{id}` | Solo proprietario (`uid`) | Solo proprietario (`uid`) in transazione | Impedisce a terzi di leggere o alterare lo storico acquisti. |
| `users/{uid}/transactions/{id}` | Solo proprietario (`uid`) | Create solo proprietario; `update`/`delete: false` | Ledger append-only immutabile. |
| `users/{uid}/e2ee_contacts/{id}` | Solo proprietario (`uid`) | Solo proprietario (`uid`) | Rubrica privata isolata per utente. |
| `user_codes/{code}` | Utenti autenticati | Solo il titolare del `uid` proprietario; blocco overwrite su codice appartenente ad altro `uid` | Immutabilità anti-hijacking del codice permanente `QNT-XXXXXX`. |
| `e2ee_chats/{pairId}/messages/{msgId}` | Solo partecipanti la cui `uid` compone `pairId` (`pairId.split('__')`) | Create solo partecipante con `senderId == request.auth.uid`; `update`/`delete: false` | Isolamento rigoroso tra coppie di utenti; impossibile leggere chat di altre coppie anche conoscendone l'ID. |
| `marketplace_items/{itemId}` | Utenti autenticati | Create autenticato (`authorUid == auth.uid`); update: autore oppure incremento sicuro `salesCount` durante transazione acquisto | Protezione catalogo contro alterazione prezzi da non-autori. |
| `meet_rooms/{code}` e `messages` | Utenti autenticati | Create/update autenticati con validazione campi | Sincronizzazione live multi-utente. |
| `legal_documents/privacy_cookie_policy` | **`if true`** (pubblica GDPR, anche senza login) | `create`/`update`: solo `isLegalAdmin()` **AND** `isValidLegalPolicy(request.resource.data)`; `delete: false` | `isLegalAdmin()` verifica `email_verified == true` e corrispondenza con owner primario (`quantalyarchitect@gmail.com`) OPPURE presenza in `legal_config/admin_auth.authorizedEmails`. |
| `legal_config/admin_auth` | Utenti autenticati (solo per verifica hash lato server/client admin) | `create`: one-time bootstrap solo se il doc non esiste ancora e valida `isValidLegalAdminAuth`; `update`: solo `isLegalAdmin()` + schema valido; `delete: false` | Impedisce il takeover post-setup e blocca payload malformati o troppo lunghi. |

---

## 8. Integrazione Google Workspace OAuth 2.0 (14 Scopes & 9 REST Services)

Quantaly adotta un'architettura **100% Google Ecosystem** client-side OAuth (nessun server intermedio riceve o conserva token OAuth dell'utente; nessun provider esterno come Jitsi).

### 14 OAuth 2.0 Scopes Configurati (`src/lib/firebase.ts`)
1. `https://www.googleapis.com/auth/classroom.courses`
2. `https://www.googleapis.com/auth/classroom.coursework.me.readonly`
3. `https://www.googleapis.com/auth/calendar`
4. `https://www.googleapis.com/auth/tasks`
5. `https://www.googleapis.com/auth/meetings.space.created`
6. `https://www.googleapis.com/auth/meetings.space.readonly`
7. `https://www.googleapis.com/auth/drive`
8. `https://www.googleapis.com/auth/documents`
9. `https://www.googleapis.com/auth/forms.body`
10. `https://www.googleapis.com/auth/contacts`
11. `https://www.googleapis.com/auth/presentations`
12. `https://www.googleapis.com/auth/gmail.readonly`
13. `https://www.googleapis.com/auth/gmail.send`
14. `https://www.googleapis.com/auth/chat.spaces.readonly`

### Lifecycle del Token OAuth
- Ottenuto da `GoogleAuthProvider.credentialFromResult(result)?.accessToken` durante `signInWithPopup` / `reauthenticateWithPopup`.
- Persistito solo in memoria/sessione (`sessionStorage`), passato direttamente come `Authorization: Bearer <token>` verso `*.googleapis.com`.
- Gestione automatica della scadenza (`401 Unauthorized` → segnalazione UI tramite `WorkspaceConnectBanner` per riautenticazione 1-click).

### 9 Client REST in `src/lib/workspaceService.ts`

| Servizio | Endpoint Google API | Operazioni Supportate |
|---|---|---|
| `driveService` | `https://www.googleapis.com/drive/v3/files` | Lista file ordinati per modifica, ricerca e metadati webViewLink |
| `gmailService` | `https://gmail.googleapis.com/gmail/v1/users/me/messages` | Lettura inbox recente (`messages` + `format=metadata`) e invio email codificate RFC 2822 base64url (`/send`) |
| `calendarService` | `https://www.googleapis.com/calendar/v3/calendars/primary/events` | `list`, `create`, `delete`, e `createMeetSession` (`conferenceDataVersion=1`, `conferenceSolutionKey.type: 'hangoutsMeet'`) |
| `docsService` | `https://docs.googleapis.com/v1/documents` | `get`, `create`, e inserimento testo via `:batchUpdate` (`insertText`) |
| `tasksService` | `https://tasks.googleapis.com/tasks/v1/users/@me/lists` | Lista tasklists, `list` tasks, `create`, `PATCH` status (`completed`/`needsAction`), `delete` |
| `formsService` | `https://forms.googleapis.com/v1/forms` | `get` struttura modulo e `create` nuovo modulo Google |
| `meetService` | `https://meet.googleapis.com/v2/spaces` | `POST` spazio conferenza (`config.accessType: 'OPEN'`) e `GET` dettagli spazio |
| `contactsService` | `https://people.googleapis.com/v1/people/me/connections` | Lettura rubrica Google Contacts (`names,emailAddresses,photos`) |
| `classroomService` | `https://classroom.googleapis.com/v1/courses` | `list` corsi, `create` corso, e `list` compiti `courses/{courseId}/courseWork` |

### Strategia Resiliente 3-Tier per Creazione Stanze Google Meet (`src/services/meetService.ts`)
1. **Tier 1 (Primario — Google Meet REST API v2)**: `POST https://meet.googleapis.com/v2/spaces` con timeout `4000ms` (`AbortController`). Restituisce `meetingUri` e `meetingCode` ufficiali.
2. **Tier 2 (Fallback Google Calendar Conference)**: se Tier 1 non è abilitato sul tenant/progetto o va in timeout, invoca `calendarService.createMeetSession` (`conferenceDataVersion=1`, `hangoutsMeet`, timeout `4000ms`) estraendo `hangoutLink`.
3. **Tier 3 (Fallback Locale Offline/No-OAuth)**: genera un codice conforme `xxx-xxxx-xxx` puntando a `https://meet.google.com/<code>`.
- In tutti i casi la stanza viene immediatamente persistita su Firestore (`meet_rooms/{code}`) e riflessa nello stato React locale così l'interfaccia si aggiorna in tempo reale senza ritardi.
- **Vincolo `X-Frame-Options: DENY`**: Google blocca l'embedding di `meet.google.com` in `<iframe>`; Quantaly fornisce quindi lo **Studio Pre-Chiamata WebRTC locale** (`navigator.mediaDevices.getUserMedia`), il lancio diretto verso Google Meet ufficiale, la chat d'aula Firestore moderata e la **trascrizione vocale live italiana** (`window.SpeechRecognition || window.webkitSpeechRecognition`, `lang = 'it-IT'`).

---

## 9. Specifiche Crittografiche Chat End-to-End (`src/lib/cryptoE2E.ts`)

### 9.1 Derivazione Deterministica del Codice Permanente (`QNT-XXXXXX`)
```ts
// Alfabeto non ambiguo a 32 caratteri (esclusi 0, O, 1, I)
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
```
- Funzione `derivePermanentUserCode(uid: string)`: calcola due hash a 32 bit distinti (FNV-1a con offset `0x811c9dc5` e variante Murmur/Knuth con seed `0x9e3779b9`) sulla stringa `uid`, mappando i bit sull'alfabeto a 32 caratteri per produrre 6 simboli univoci con prefisso `QNT-`.
- **Proprietà**: deterministico (stesso `uid` → stesso codice su ogni dispositivo), immutabile (bloccato in `user_codes/{code}`), human-friendly.

### 9.2 Protocollo Crittografico Web Crypto API (`crypto.subtle`)
| Fase | Algoritmo / Parametri | Note di Sicurezza |
|---|---|---|
| **Generazione Identità** | `ECDH`, curva `P-256` (`namedCurve: 'P-256'`) | Eseguita da `ensureUserKeyPair(uid)`. Coppia esportata in JWK e salvata **solo** nel `localStorage` locale (`quantaly_e2ee_keypair_v1_{uid}`). La chiave privata non è mai trasmessa in rete. |
| **Pubblicazione Chiave Pubblica** | `JsonWebKey` (`kty: 'EC', crv: 'P-256', x, y`) | Salvata in `users/{uid}.e2eePublicKeyJwk` e `user_codes/{code}.publicKeyJwk`. |
| **Key Agreement** | `ECDH.deriveBits` (256 bit shared secret) | Calcolato tra la chiave privata locale e la chiave pubblica del peer. |
| **Key Derivation (KDF)** | `HKDF` con hash `SHA-256` | `salt`: UTF-8 `quantaly-e2ee-v1:${pairId}`; `info`: UTF-8 `aes-256-gcm-chat` → deriva chiave simmetrica `AES-GCM` a **256 bit** (non estraibile). |
| **Cifratura Messaggio** | `AES-256-GCM` | Ogni messaggio genera un IV casuale crittografico di **96 bit** (`crypto.getRandomValues(new Uint8Array(12))`). Fornisce confidenzialità + integrità autenticata (tag 128 bit). |
| **Fallback Peer Pre-Key** | `SHA-256('quantaly-pair-key-v1:' + pairId)` → `AES-256-GCM` | Usato solo transitoriamente se il destinatario non ha ancora pubblicato la propria `publicKeyJwk`; appena entrambi hanno chiavi P-256, l'upgrade a `ECDH-P256-AES-256-GCM` è automatico. |
| **Verifica Anti-MITM** | `computeSafetyFingerprint(keyA, keyB, pairId)` | Canonizza e ordina i due JWK pubblici + `pairId`, calcola `SHA-256`, estrae i primi 64 bit formattati in 4 blocchi esadecimali `XXXX XXXX XXXX XXXX` per confronto out-of-band. |

### 9.3 Modello di Minaccia & Limiti Dichiarati
- **Protetto contro**: ispezione passiva del database Firestore, lettura server-side dei messaggi, alterazione dei ciphertext in transito/storage (rilevata dal tag GCM), accesso cross-conversation (bloccato da `firestore.rules` su `pairId`).
- **Nota architetturale**: le chiavi private sono legate al dispositivo (`localStorage`). Se un utente cancella i dati del browser o cambia dispositivo, verrà generata una nuova coppia P-256 e i vecchi messaggi cifrati con la chiave precedente non potranno essere decifrati dal nuovo dispositivo (comportamento atteso in un modello zero-server-key).

---

## 10. Contratti API Server-Side (`/api/*`)

Tutti i Route Handlers sono validati con **Zod** e gestiscono errori tipizzati con codici HTTP semantici (`400`, `401`, `403`, `409`, `500`).

| Endpoint | Metodi | Input / Schema | Comportamento & Fallback |
|---|---|---|---|
| `/api/legal/auth` | `GET`, `POST` | `POST`: `{ action: 'hash-setup' | 'verify', password, storedHash?, storedSalt? }` | Verifica password admin legale via `process.env.LEGAL_ADMIN_PASSWORD` (`SHA-256` + `timingSafeEqual`) o via `scrypt` (`N=16384, r=8, p=1`, 64 byte) contro hash salvato su Firestore. Zero scrittura su disco locale. |
| `/api/ai` | `POST` | `{ prompt, context?, mode?: 'tutor' | 'decompose' | 'summary' }` | Se `process.env.NVIDIA_API_KEY` è presente, invoca `https://integrate.api.nvidia.com/v1/chat/completions` (`deepseek-ai/deepseek-v4-pro`); altrimenti attiva il fallback deterministico italiano `quantaly-template-engine` per scomposizione compiti e riassunti lezione senza mai andare in errore. |
| `/api/moderation` | `POST` | `{ text, roomType? }` | Filtro anti-tossicità HITL: usa NVIDIA NIM se configurato + regex locale deterministica `LOCAL_TOXICITY_REGEX` per bloccare insulti, minacce e linguaggio inappropriato prima della pubblicazione in chat. |
| `/api/awards/wall` | `GET`, `POST` | `GET`: estrae 5 domande random da pool STEM a 7 materie con opzioni mescolate server-side. `POST`: `{ correctCount, tabSwitches, spheres }` | Calcola server-side penalità anti-cheat (`multiplier = max(0.4, 1 - violations * 0.25)`) e caduta sfere sul tabellone **The Wall** (`[150, 300, 500, 300, 150]`), restituendo punteggio e crediti `$QNT` certificati dal server. |
| `/api/marketplace/buy` | `POST` | `{ itemId, buyerUid, price }` | Validazione parametri di acquisto server-side a supporto della transazione atomica Firestore. |
| `/api/demo-notify` | `POST` | — | Endpoint diagnostico per test del flusso notifiche client/SW (`fcmConfigured: false`). |

---

## 11. Governance Legale Globale & Autenticazione Admin Serverless-Safe

Progettata specificamente per funzionare senza perdita di stato su ambienti **serverless stateless** (Vercel, Cloud Run, Firebase App Hosting):

### Architettura a 2 Livelli di Persistenza (Zero Local Filesystem)
1. **Priorità 1 — Variabile d'Ambiente di Produzione (`LEGAL_ADMIN_PASSWORD`)**:
   - Letta esclusivamente server-side in `src/app/api/legal/auth/route.ts`.
   - Confrontata in tempo costante (`crypto.timingSafeEqual` sui digest `SHA-256` di lunghezza fissa 32 byte) per prevenire timing attack.
   - `GET /api/legal/auth` informa la UI se `envConfigured: true`, nascondendo il wizard di primo setup.
2. **Priorità 2 — Primo Setup Guidato persistito su Firestore (`legal_config/admin_auth`)**:
   - Se `LEGAL_ADMIN_PASSWORD` non è impostata, al primo accesso dell'admin l'endpoint `/api/legal/auth` (`action: 'hash-setup'`) genera un sale crittografico casuale da 16 byte esadecimali (`randomBytes(16).toString('hex')`) e calcola l'hash `crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 })`.
   - Solo hash e salt (mai la password in chiaro) sono salvati in Firestore `legal_config/admin_auth` insieme all'array `authorizedEmails`.
   - Le `firestore.rules` consentono la creazione del documento `legal_config/admin_auth` **una sola volta** (quando `!exists(...)`) e vincolano tutti gli aggiornamenti successivi a `isLegalAdmin()`.

### Sicurezza UI & Propagazione Real-Time
- Lo stato di sblocco admin (`adminUnlocked`) vive **esclusivamente in memoria React** (nessun flag o token salvato in `localStorage`/`sessionStorage`): chiudendo o ricaricando la scheda la sessione di editing si richiude automaticamente.
- Rendering **zero-XSS**: nessun uso di `dangerouslySetInnerHTML`; i contenuti sono renderizzati come testo strutturato React.
- Propagazione globale istantanea: ogni client (autenticato o ospite su `/privacy`) ascolta `onSnapshot(doc(db, 'legal_documents', 'privacy_cookie_policy'))`, ricevendo le nuove versioni in tempo reale.

---

## 12. Motore BES/DSA Adattivo & Aurora Boreale GPU-Accelerated

### 12.1 Applicazione DOM in Tempo Reale (`useQuantalyApp.ts` + `src/app/globals.css`)
Le impostazioni `NeuroSettings` vengono mappate direttamente su `document.documentElement`:
- **CSS Custom Properties**:
  - `--q-font-scale`, `--q-letter-spacing`, `--q-word-spacing`, `--q-line-height`
  - `--q-aurora-primary`, `--q-aurora-secondary`, `--q-aurora-scale`, `--q-aurora-opacity`
- **Attributi Data & Classi Root**:
  - `data-font`: `default | dyslexic | lexend | atkinson`
  - `data-contrast`: `glow-dark | high-contrast | sepia | soft-cream | monochrome`
  - `data-overlay`: `none | warm-cream | soft-yellow | calm-blue | mint-green`
  - `data-reduced-motion="true"`, `data-focus-highlight="true"`
- **Font caricati**: `Bricolage Grotesque`, `Plus Jakarta Sans`, `Lexend`, `Atkinson Hyperlegible` (Google Fonts) + `OpenDyslexic`.
- **Overlay Attivi**:
  - *Reading Line Mask*: fascia semitrasparente `pointer-events-none` ancorata alla coordinata `clientY` del puntatore.
  - *Specular Letters Highlighter*: trasforma l'anteprima/contenuti evidenziando `b` (`#60A5FA`), `d` (`#FF6B2B`), `p` (`#34D399`), `q` (`#FB7185`).
  - *Bionic Reading*: avvolge in `<strong>` i primi `Math.ceil(word.length * 0.45)` caratteri di ogni parola.
  - *TTS Italiano*: `window.speechSynthesis` con selezione automatica voce `it-IT`, `rate` (`0.6–1.4`) e `pitch` (`0.8–1.2`).

### 12.2 Motore Aurora Boreale Localizzato (`src/components/ui/AuroraBackdrop.tsx`)
- **Principio di localizzazione**: montato **solo** dietro hero, header focali e card chiave tramite prop `variant: 'hero' | 'header' | 'card' | 'preview'` (mai come overlay rumoroso su tutta l'app).
- **Performance GPU**: animazioni basate esclusivamente su `transform` e `opacity` (`aurora-blob-a`, `aurora-blob-b`, `aurora-veil`) con `will-change: transform` e `pointer-events: none` (zero layout thrashing, 60fps fluidi anche su mobile).
- **Respect Accessibility**: si disattiva automaticamente quando `neuroSettings.reducedMotion === true` oppure quando la media query OS `(prefers-reduced-motion: reduce)` è attiva.
- **Sync Istantaneo Multi-Componente**: le modifiche dallo slider emettono l'evento custom `quantaly-aurora-change` e aggiornano `localStorage['quantaly_aurora_prefs']`, sincronizzando simultaneamente tutte le istanze montate prima ancora del round-trip Firestore.

---

## 13. Architettura PWA Avanzata, Service Worker & Opt-In Update State Machine

### 13.1 Web App Manifest (`/public/manifest.json`)
- `display: "standalone"`, `display_override: ["window-controls-overlay", "standalone"]`
- `theme_color: "#000000"`, `background_color: "#000000"`, `orientation: "portrait-primary"`
- Icone valide PNG: `pwa-192.png` (`any`), `pwa-512.png` (`any`), `pwa-maskable-512.png` (`maskable`), più `apple-touch-icon.png` (`180×180`).
- **4 App Shortcuts**:
  1. `/?tab=meet` — Aula Google Meet
  2. `/?tab=chat` — Chat Crittografata E2EE
  3. `/?tab=calendar` — Agenda Calendar
  4. `/?tab=accessibility` — Impostazioni BES/DSA

### 13.2 Service Worker Unificato (`/public/sw.js` — Cache `quantaly-pwa-v2.6`)
| Tipo Richiesta | Strategia Caching | Dettagli |
|---|---|---|
| **Precache Install** | Cache-On-Install | Precarica `/`, `/offline`, `/privacy`, `/manifest.json`, `/icon.svg`, `/pwa-192.png`, `/pwa-512.png`, `/pwa-maskable-512.png`, `/apple-touch-icon.png`. |
| **Navigazioni HTML (`mode === 'navigate'`)** | **Network-First** + Fallback `/offline` | Garantisce contenuti sempre aggiornati online; in assenza di rete serve la cache della pagina o `/offline`. |
| **Asset statici (`/_next/static/`, font, immagini, icone)** | **Stale-While-Revalidate** | Risposta istantanea da cache con aggiornamento silenzioso in background. |
| **API & Auth (`/api/*`, `googleapis.com`, `firestore.googleapis.com`)** | **Network-Only (Bypass)** | Mai messi in cache dal SW per prevenire risposte stale o leak di dati autentificati. |
| **Comandi MessageChannel** | `SKIP_WAITING` & `CLEAR_CACHE` | Gestiti esplicitamente dal client (`usePwa.ts`). |

### 13.3 State Machine di Aggiornamento Sicuro (Anti-Data-Loss)
Progettata per **non ricaricare mai la pagina a sorpresa** mentre l'utente sta digitando in Chat E2EE o compilando un modulo:
1. Il nuovo Service Worker entra in stato `installed` / `waiting` e **NON** chiama mai `self.skipWaiting()` automaticamente durante `install`.
2. `usePwa.ts` intercetta `registration.waiting` / `updatefound` e imposta `updateAvailable = true`.
3. `PwaStatusLayer.tsx` mostra un toast discreto in basso con il pulsante esplicito **"Aggiorna"**.
4. Solo al clic dell'utente, `applyUpdate()` imposta `userApprovedReloadRef.current = true` e invia `waitingWorker.postMessage({ type: 'SKIP_WAITING' })`.
5. Il listener `controllerchange` esegue `window.location.reload()` **esclusivamente** se `userApprovedReloadRef.current === true`.

### 13.4 Esperienza Nativa Mobile
- **`PwaInstallButton.tsx`**: intercetta `beforeinstallprompt` su Android/Chrome/Edge; su iOS Safari rileva `navigator.userAgent` + `!standalone` e apre un bottom sheet istruttivo.
- **Web Share API**: helper `shareContent()` in `usePwa.ts` che invoca `navigator.share({ title, text, url })` con fallback automatico su `navigator.clipboard.writeText`.
- **Safe Area & Touch Targets**: utility CSS `pb-safe` (`env(safe-area-inset-bottom)`), `MobileBottomNav` fissa `< lg` con target `>= 44×44px`.

---

## 14. Motore Economico `$QNT`, Marketplace Atomico, Quiz & Quantaly Awards

### Transazione Atomica Acquisto Marketplace (`src/services/marketplaceService.ts`)
Eseguita tramite `runTransaction(db, async (tx) => { ... })`:
1. Legge `users/{buyerUid}`, `marketplace_items/{itemId}` e `users/{buyerUid}/purchases/{itemId}` dentro la stessa transazione.
2. Verifica che la risorsa non sia già stata sbloccata (idempotenza anti-doppio-addebito).
3. Verifica che `userData.qntTokens >= itemData.price` sul saldo live server-side.
4. Esegue atomicamente:
   - Decremento `users/{buyerUid}.qntTokens`
   - Creazione ricevuta `users/{buyerUid}/purchases/{itemId}`
   - Scrittura voce append-only `users/{buyerUid}/transactions/{txId}` (`type: 'debit'`)
   - Incremento `marketplace_items/{itemId}.salesCount`
- **Pubblicazione PDF**: valida file fino a 5 MB in UI; per persistenza inline sicura nel documento Firestore (limite 1 MB per doc) gestisce `pdfDataUrl` fino a ~650 KB con fallback generatore PDF-1.4 nativo (`src/lib/pdf.ts`). Accredita automaticamente `+50 $QNT` e registra la voce nel ledger.

### Quantaly Awards & Anti-Cheat (`AwardsView.tsx` + `/api/awards/wall`)
- Listener `document.addEventListener('visibilitychange', ...)` attivo durante la manche da 90s: ogni uscita dalla scheda incrementa `tabSwitches` e notifica l'utente.
- Calcolo finale server-side in `/api/awards/wall`: applica il fattore fair-play `max(0.4, 1 - violations * 0.25)` e simula la caduta delle sfere sul tabellone `[150, 300, 500, 300, 150]`.
- Salvataggio punteggio in `awards_leaderboard` + aggiornamento stanza Squad in `awards_rooms/{code}` + accredito `$QNT` nel profilo utente e nel ledger.

---

## 15. Variabili d'Ambiente, Build, Lint & Guida Deploy (Vercel / Cloud Run / Firebase)

### Variabili d'Ambiente (`.env.example`)
```env
# Firebase configuration is loaded automatically from firebase-applet-config.json.

# Optional: NVIDIA NIM API key for real AI responses (/api/ai) and chat moderation (/api/moderation).
NVIDIA_API_KEY=

# Optional (recommended for Vercel/production): Server-side admin password to edit global Privacy & Cookie Policy.
LEGAL_ADMIN_PASSWORD=
```

### Comandi di Verifica & Build
```bash
# 1. Installazione dipendenze
npm install

# 2. Controllo ESLint (Next.js core-web-vitals + TypeScript)
npm run lint

# 3. Build di produzione (TypeScript check + bundle standalone)
npm run build

# 4. Avvio server di produzione
npm run start
```

### Checklist Operativa di Produzione (Vercel / Firebase / Cloud Run)
1. **Impostare `LEGAL_ADMIN_PASSWORD`** nelle Environment Variables di produzione (es. Vercel Project Settings → Environment Variables) per avere l'autenticazione admin legale completamente stateless e indipendente da Firestore bootstrap.
2. **Impostare opzionalmente `NVIDIA_API_KEY`** per attivare il modello `deepseek-ai/deepseek-v4-pro` su `/api/ai` e `/api/moderation` (in assenza, i fallback italiani deterministici restano pienamente operativi).
3. **Verificare Domini Autorizzati in Firebase Auth & Google Cloud OAuth Consent Screen**: aggiungere il dominio finale (es. `quantaly.vercel.app` o dominio custom) tra gli *Authorized Domains* di Firebase Authentication e tra le *Authorized JavaScript Origins* del client OAuth Web.
4. **Deploy delle Regole Firestore**: eseguire `firebase deploy --only firestore:rules` a ogni modifica di `/firestore.rules`.
5. **Verifica HTTPS Obbligatoria**: Web Crypto API (`crypto.subtle`), Service Worker (`/sw.js`), WebRTC (`getUserMedia`) e PWA Installability richiedono contesto sicuro (`https://` o `localhost`).
6. **Verifica Post-Deploy Consigliata**:
   - Aprire `/privacy` in finestra anonima (conferma lettura pubblica GDPR senza login).
   - Verificare registrazione Service Worker `quantaly-pwa-v2.6` in DevTools → Application → Service Workers.
   - Eseguire Lighthouse PWA & Accessibility audit su viewport mobile.

---

## 16. Aggiornamento Architetturale Quantaly v3.0 (Hardening di Produzione & Innovazioni EdTech)

La release **v3.0** introduce un consolidamento profondo su scalabilità Firestore, sicurezza Zero-Trust e 5 innovazioni EdTech native:

### 16.1 Scalabilità Marketplace, Paywall & Deduplicazione Contenuti
- **Split Catalogo / Payload (`marketplace_items` vs `marketplace_contents`)**: i documenti del catalogo pubblico contengono solo metadati leggeri (eliminando l'egress Base64 dalla lista catalogo). Il contenuto integrale (`pdfDataUrl`, `extractedText`) vive in `marketplace_contents/{itemId}`, protetto in `firestore.rules` da verifica server-side `authorUid == auth.uid || exists(.../purchases/$(itemId))`.
- **Contatore Vendite Distribuito (Sharded Counters)**: gli acquisti incrementano uno shard casuale in `marketplace_items/{itemId}/sales_shards/{0..9}` per superare il limite Firestore di 1 write/sec per singolo documento.
- **Anti-Farming Deduplicazione SHA-256**: `marketplace_content_hashes/{hashHex}` impedisce di ricaricare gli stessi appunti per accumulare indebitamente crediti `+50 $QNT`.
- **Local-First IndexedDB Vault (`src/lib/localVaultDb.ts`)**: i PDF sbloccati e i PDF BES/DSA riconvertiti sono archiviati in IndexedDB (`quantaly_local_vault_v3`) superando il tetto di 5 MB del `localStorage`.

### 16.2 Zero-Trust E2EE v3 & Codici CSPRNG ad Alta Entropia
- **Rimozione definitiva del fallback deterministico `pairId`**: nessun messaggio viene mai cifrato con chiavi derivabili da `pairId`.
- **Chiavi Private Non-Estraibili in IndexedDB (`quantaly_e2ee_keystore_v3`)**: le chiavi ECDH P-256 sono generate con `extractable: false` tramite Web Crypto API e salvate come `CryptoKey` in IndexedDB (con rimozione automatica dei vecchi JWK da `localStorage`).
- **Per-Message Ephemeral ECDH Forward Secrecy (`v3-ephemeral`)**: ogni messaggio genera una CEK simmetrica AES-256-GCM effimera a 256 bit incapsulata separatamente per destinatario e mittente tramite ECDH effimero P-256.
- **Codici Utente CSPRNG (`QNT-XXXX-XXXX`)**: entropia a 8 caratteri Crockford Base32 ($32^8 \approx 1,1 \times 10^{12}$ combinazioni) con lock atomico in `user_codes/{code}` (retrocompatibile con codici legacy a 6 caratteri).

### 16.3 Quantaly Awards & The Wall 100% Server-Authoritative
- `POST /api/awards/wall` (`action: 'get_stem_pack'`) **non invia mai** `correctOption` al client: sigilla `{ matchId, issuedAt, expectedAnswers }` in un `matchToken` cifrato **AES-256-GCM** (`AWARDS_MATCH_SECRET`).
- `action: 'drop_the_wall'` verifica il tag GCM, blocca replay tramite `consumedMatchIds`, controlla il tempo trascorso (bloccando risposte bot `< 1.5s` o scadute `> 120s`) e calcola punteggio e `$QNT` esclusivamente sul server.

### 16.4 Rate Limiting, Code Splitting & Zero-WebSocket su `/privacy`
- **Sliding-Window Rate Limiting & Semantic TTL Cache (`src/lib/rateLimit.ts`)**: protezione contro abusi e burst applicata su `/api/ai`, `/api/moderation`, `/api/awards/wall`, `/api/marketplace/extract-pdf`, `/api/marketplace/convert-pdf`, `/api/legal/auth` e `/api/compliance/dpia`, con timeout circuit-breaker (`AbortController`) sulle chiamate NVIDIA NIM.
- **Route/Tab Code Splitting (`next/dynamic`)**: tutte le 14 viste di `AppShell.tsx` vengono caricate su richiesta in chunk separati.
- **Zero-WebSocket anonimi su `/privacy`**: visitatori e studenti leggono la policy via `getDoc` con cache client di 5 minuti; `onSnapshot` si attiva solo quando l'amministratore sblocca l'editor.

### 16.5 Le 5 Innovazioni EdTech v3.0
1. **Neuro-Semantic Reflow Engine (`src/lib/italianSyllabifier.ts` + `BesPdfReaderModal.tsx` + `besPdfConverter.ts`)**: sillabazione algoritmica fonetica italiana bicolore dal vivo e nei PDF BES/DSA riconvertiti + **Karaoke TTS sincronizzato parola per parola** (`utterance.onboundary`).
2. **Tiered Hybrid AI Router (`src/lib/hybridAiRouter.ts`)**: rilevamento capacità WebGPU/RAM del dispositivo + pre-filtro tossicità deterministico Tier-0 a 0ms lato client prima delle chiamate server.
3. **Motore Pedagogico Socratico + Verificatore Matematico Deterministico (`src/lib/mathVerifier.ts` + `/api/ai`)**: modalità `mode: 'socratic'` abbinata a un parser matematico ricorsivo zero-`eval` che valida equazioni ed espressioni prima della risposta del tutor.
4. **Local-First IndexedDB Vault**: lettura istantanea offline e riconversione BES/DSA di grandi PDF nel Vault.
5. **MIUR Multi-Tenancy & Compliance-as-Code DPIA PDF (`/api/compliance/dpia`)**: supporto Codice Meccanografico MIUR nel profilo (`schoolCode`) ed esportazione 1-click del documento PDF **DPIA Art. 35 & Registro Trattamenti Art. 30 GDPR**.

---

## 17. Aggiornamento Architetturale Quantaly v3.1 (Vision AI Socratica, Flashcard SM-2 & Catalogo 60 Pacchetti Superiori)

La release **v3.1** estende l'Hub Studio AI (`src/components/features/workspace/WorkspaceView.tsx`) e il Marketplace scolastico introducendo tre capacità core progettate in conformità stretta a GDPR, EU AI Act (Reg. UE 2024/1689) e Linee Guida MIM 2025 / AgID 2026:

### 17.1 Foto Esercizio → Spiegazione Socratica (`POST /api/ai/vision` + `VisionSocraticPanel.tsx`)
- **Rimozione EXIF/GPS On-Device (Privacy-by-Design)**: prima di qualsiasi invio di rete, `stripExifAndResizeImage()` ricodifica l'immagine selezionata tramite `<canvas>` HTML5 in JPEG (max 1400px, qualità `0.84`), eliminando integralmente coordinate GPS, modello smartphone e metadati fotocamera.
- **Validazione Rigorosa & Guardrail Biometrico (Art. 5(1)(f) AI Act)**: schema `zod` che ammette esclusivamente `image/jpeg`, `image/png`, `image/webp` (max ~3.2 MB, rifiuto SVG/HTML), rate-limit `ai-vision` (`15 req/min`), zero archiviazione su Firestore o filesystem (elaborazione 100% stateless in RAM) e rifiuto esplicito (`HTTP 422`, `biometricRefusal: true`) per immagini contenenti volti umani, emozioni o documenti d'identità.
- **Routing Protetto + `piiRedactor.ts` + `mathVerifier.ts`**: l'invocazione esterna verso NVIDIA NIM Vision (`meta/llama-3.2-11b-vision-instruct`) è abilitata solo previa verifica crittografica del Firebase ID Token (`verifyFirebaseIdToken`); in modalità demo/ospite o senza `NVIDIA_API_KEY` opera il motore Socratico deterministico locale. Ogni testo e trascrizione OCR attraversa `redactPiiForAi()` e `detectMathExpressionInPrompt()`/`verifyMathExpression()`, restituendo sempre il blocco di trasparenza Art. 50 AI Act (`aiGenerated`, `aiNotice`, `aiCompliance`).

### 17.2 PDF / Appunti → Flashcard AI & Spaced Repetition SM-2 (`POST /api/ai/flashcards` + `FlashcardStudioPanel.tsx` + `src/lib/flashcardsStore.ts`)
- **Estrazione Stateless PDF/Testo**: `POST /api/ai/flashcards` (rate-limit `20 req/min`, max PDF 4 MB) estrae testo in memoria tramite `unpdf`, redige i dati personali con `piiRedactor.ts`, verifica eventuali espressioni con `mathVerifier.ts` e genera 4–12 schede strutturate (`front`, `back`, `hint`, `topic`) tramite NVIDIA NIM (`deepseek-ai/deepseek-v4-pro`, solo utenti autenticati) o estrattore NLP deterministico italiano offline-safe.
- **Algoritmo SM-2 Locale Non Valutativo**: i mazzi e gli intervalli di ripetizione dilazionata (`repetitions`, `intervalDays`, `easeFactor`, `nextReviewAt`) sono salvati **esclusivamente sul dispositivo dell'utente** in `localStorage` sotto la chiave `quantaly_flashcards_v1_{uid}`. Nessun punteggio di ripasso è mai inviato ai docenti né genera voti scolastici (esclusione documentata dall'Alto Rischio All. III punto 3 EU AI Act).
- **Integrazione 1-Click Cross-Modulo**: disponibile nell'Hub Studio AI (da Google Docs/testo/PDF), dal Tutor Vision AI (*"Trasforma in Flashcard"*) e direttamente dentro il lettore modale degli appunti Marketplace (`BesPdfReaderModal.tsx` → *"Crea Flashcard AI"*), con piena compatibilità BES/DSA e sintesi vocale italiana.

### 17.3 Catalogo Launch Marketplace: 60 Pacchetti Superiori Pronti (`src/data/seedMarketplaceCatalog.ts`)
- **Superamento del Cold-Start**: 60 pacchetti didattici originali, royalty-free e privi di violazioni di copyright (L. 633/1941) redatti da *Redazione Didattica Quantaly* (`authorUid: 'quantaly-editorial-seed'`) su 7 discipline chiave delle scuole superiori italiane: **Matematica (12)**, **Fisica (10)**, **Informatica (10)**, **Storia (10)**, **Inglese (8)**, **Chimica (5)** e **Letteratura (5)**.
- **Zero Paywall Predatorio & Sblocco Server-Authoritative**: include pacchetti gratuiti (`0 $QNT`) per ogni materia e risorse accessibili (`35–65 $QNT`, immediatamente sbloccabili col bonus meritocratico iniziale). `POST /api/marketplace/buy` risolve atomicamente in transazione Firestore anche gli ID `seed-*` tramite `getSeedMarketplaceItemById()`, mentre `marketplaceService.ts` (cache `quantaly_marketplace_catalog_v4`) mantiene il catalogo leggero e idrata il testo strutturato in `IndexedDB` (`quantaly_local_vault_v3`) allo sblocco per il Lettore BES/DSA, il Reflow PDF A4 e la generazione Flashcard AI.

---

## 18. Release v3.1 Obsidian Precision — Database Enterprise, Funnel B2B2C & Guida Produzione Vercel

### 18.1 Infrastruttura Firebase Consolidata (`gen-lang-client-0255772272`)
- **Cloud Firestore Enterprise**: database dedicato `ai-studio-quantaly-6932ce6a-8b96-4b1b-99f9-fe2a8e62d264` (`europe-west2` in fase Beta; target `europe-west8` Milano per convenzioni PA), configurato con `ignoreUndefinedProperties: true` in `src/lib/firebase.ts` e `src/lib/firebaseAdmin.ts`.
- **11 Indici Compositi Enterprise (`firestore.indexes.json`)**: `fieldOverrides: []` per piena compatibilità Enterprise Edition, con indici su `users`, `chat_messages`, `meet_rooms`, `marketplace_items`, `global_quizzes`, `awards_leaderboard`, `user_invites`, `encrypted_conversations` e `notifications`.
- **Realtime Database Sigillato (`database.rules.json`)**: `.read: false, .write: false` sul RTDB di progetto, centralizzando tutta la persistenza su Cloud Firestore + `firestore.rules` v3.1 (con regola finale catch-all `allow read, write: if false`).
- **Bootstrap Idempotente Server-Side (`POST /api/admin/bootstrap-firestore` + `src/lib/firestoreBootstrap.ts`)**: inizializza automaticamente `legal_documents/privacy_cookie_policy`, `system_meta/schema_v3_1` e il catalogo seed alla prima sessione autenticata.

### 18.2 Design System Obsidian Precision, Onboarding & Pagine Pubbliche B2B2C
- **Motion & Design Tokens (`src/lib/motionConfig.ts`, `src/app/globals.css`)**: primitiva `OBSIDIAN_SPRING`, curva `OBSIDIAN_EASE`, canvas `#000000` / `#0D0E10`, accento `#FF6B2B`, rispetto integrale di `useReducedMotion()` e di tutte le modalità di Comfort Visivo (High Contrast, Sepia, Soft Cream, Monochrome).
- **Dizionario UI Umano (`src/config/navigation.ts`, `src/config/plans.ts`)**: *Lettura Chiara*, *Quantaly Tutor*, *Libreria Privata*, *Messaggi Protetti*, *Archivio di Classe*, *Codice Quantaly*, *Crediti QNT*, *Comfort Visivo* (mantenendo invariati gli identificativi interni di Firestore e API).
- **Onboarding & Viral Loop**: `FirstMagicMoment.tsx` (demo interattiva Lettura Chiara con sillabazione italiana e Web Speech API al primo login), pass metallico **Codice Quantaly** in `ProfileSettings.tsx`, footer discreto `Impaginato con Lettura Chiara · Quantaly` nei PDF (`besPdfConverter.ts`) e **Awards Share Card** 9:16 / 1:1 senza PII (`AwardsShareCardModal.tsx`).
- **Route Pubbliche B2B2C & Trasparenza**:
  - `/` (`ObsidianLandingPage.tsx` ↔ `WelcomeScreen.tsx` ↔ `AppShell.tsx`): landing pubblica con preview Lettura Chiara e idratazione automatica utenti già autenticati.
  - `/scuole` (`src/app/scuole/page.tsx`): adozione istituzionale 0 €, Kit Dirigente & DPO (`/api/compliance/dpia`) e modulo validato Scuola Pilota.
  - `/genitori` (`src/app/genitori/page.tsx`): pagina personalizzabile (`?name=&trigger=&school=`) con slider Before/After Lettura Chiara, confronto AI Generica vs Quantaly Tutor, ancoraggio razionale prezzi IVA inclusa (`96 €/anno`, `9,90 €/mese`, `149 €/anno` Famiglia fino a 3 figli) e prenotazione Beta senza carta.
  - `/trust` (`src/app/trust/page.tsx`): Trust Center pubblico in italiano chiaro, 4 pilastri tecnici, quadro normativo 14 fonti, stato trasparenza v3.1 e schema DPA Art. 28 espandibile.
  - `PlusUpgradeSheet.tsx`: foglio *Ask-a-Parent* (WhatsApp + copia link `/genitori`) collegato ai 3 trigger (`tutor_limit`, `pdf_full_book`, `exam_sim`).

### 18.3 Checklist Produzione Vercel
1. **Variabili d'Ambiente su Vercel (Project Settings → Environment Variables)**:
   - `FIREBASE_SERVICE_ACCOUNT_KEY` (JSON Service Account di `gen-lang-client-0255772272`, su una riga)
   - `FIREBASE_DATABASE_ID` = `ai-studio-quantaly-6932ce6a-8b96-4b1b-99f9-fe2a8e62d264`
   - `AWARDS_MATCH_SECRET` (chiave random >= 32 caratteri)
   - `LEGAL_ADMIN_PASSWORD` (password editor Privacy/Cookie)
   - `NVIDIA_API_KEY` (opzionale per inferenza NIM cloud; fallback deterministico attivo in assenza)
   - `NEXT_PUBLIC_PRIVACY_EMAIL` (`privacy@quantaly.it`) e `NEXT_PUBLIC_DPO_EMAIL` (`dpo@quantaly.it`)
2. **Firebase Authentication → Authorized Domains**: aggiungere il dominio `*.vercel.app` e il dominio personalizzato (es. `quantaly.it`, `www.quantaly.it`).
3. **Verifica Build Locale / CI**: `npm run build && npm run lint` (0 errori, 0 warning).
