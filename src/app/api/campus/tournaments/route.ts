import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  buildSingleEliminationBracket,
  createCampusNotice,
  handleCampusApiError,
  requireCommitteePass,
  requireNotCampusBanned,
  resolveCampusContext,
} from '@/lib/campusAuth';
import type {
  BracketPlayerSlot,
  CampusTournamentStatus,
  SchoolTournament,
  TournamentParticipant,
  TreasuryLedgerEntry,
} from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createTournamentSchema = z.object({
  action: z.literal('create'),
  title: z.string().trim().min(3).max(120),
  discipline: z.enum(['tennistavolo', 'freccette_soft', 'biliardo', 'docenti_vs_studenti']),
  maxPlayers: z.union([z.literal(8), z.literal(16), z.literal(32)]),
  entryFeeEur: z.number().min(0).max(50).default(5),
  wildcardCostQnt: z.number().int().min(50).max(5000).default(250),
  eventDate: z.string().trim().min(4).max(64),
  location: z.string().trim().min(2).max(120),
});

const joinTournamentSchema = z.object({
  action: z.literal('join'),
  tournamentId: z.string().trim().min(1).max(128),
  className: z.string().trim().min(1).max(32).optional(),
  useWildcardQnt: z.boolean().default(false),
});

const generateBracketSchema = z.object({
  action: z.literal('generate_bracket'),
  tournamentId: z.string().trim().min(1).max(128),
});

const advanceMatchSchema = z.object({
  action: z.literal('advance_match'),
  tournamentId: z.string().trim().min(1).max(128),
  matchId: z.string().trim().min(1).max(64),
  scoreA: z.number().int().min(0).max(999),
  scoreB: z.number().int().min(0).max(999),
  winnerUid: z.string().trim().min(1).max(128),
});

const confirmFeeSchema = z.object({
  action: z.literal('confirm_fee'),
  tournamentId: z.string().trim().min(1).max(128),
  participantUid: z.string().trim().min(1).max(128),
});

const revokeFeeSchema = z.object({
  action: z.literal('revoke_fee'),
  tournamentId: z.string().trim().min(1).max(128),
  participantUid: z.string().trim().min(1).max(128),
  reason: z.string().trim().max(240).optional(),
});

const revokeTournamentSchema = z.object({
  action: z.literal('revoke_tournament'),
  tournamentId: z.string().trim().min(1).max(128),
  reason: z.string().trim().min(3).max(280),
});

const restoreTournamentSchema = z.object({
  action: z.literal('restore_tournament'),
  tournamentId: z.string().trim().min(1).max(128),
});

const tournamentActionSchema = z.discriminatedUnion('action', [
  createTournamentSchema,
  joinTournamentSchema,
  generateBracketSchema,
  advanceMatchSchema,
  confirmFeeSchema,
  revokeFeeSchema,
  revokeTournamentSchema,
  restoreTournamentSchema,
]);

const PODIUM_REWARDS = {
  first: 150,
  second: 90,
  third: 50,
};

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-tournaments',
    maxRequests: 40,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe operazioni sui tornei. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const auth = await resolveCampusContext(req, rl.headers);
    if (!auth.ok) return auth.response;
    const { ctx } = auth;

    const rawBody = await req.json().catch(() => null);
    const parsed = tournamentActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri torneo non validi.', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const adminDb = getAdminDb();
    const data = parsed.data;
    const now = new Date().toISOString();

    // -----------------------------------------------------------------------
    // ACTION 1: CREATE TOURNAMENT (Committee Only)
    // -----------------------------------------------------------------------
    if (data.action === 'create') {
      const denied = await requireCommitteePass(req, ctx, rl.headers);
      if (denied) return denied;

      const id = `trn-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const tournament: SchoolTournament = {
        id,
        miurCode: ctx.miurCode,
        title: data.title,
        discipline: data.discipline,
        status: 'open',
        maxPlayers: data.maxPlayers,
        entryFeeEur: Math.round(data.entryFeeEur * 100) / 100,
        wildcardCostQnt: data.wildcardCostQnt,
        eventDate: data.eventDate,
        location: data.location,
        participants: [],
        bracketMatches: [],
        createdBy: ctx.uid,
        createdAt: now,
      };

      await adminDb.collection('school_tournaments').doc(id).set(tournament);

      const disciplineNames: Record<string, string> = {
        tennistavolo: 'Tennistavolo',
        freccette_soft: 'Freccette Soft-Tip',
        biliardo: 'Biliardo',
        docenti_vs_studenti: 'Sfida Docenti vs Studenti',
      };
      await createCampusNotice({
        miurCode: ctx.miurCode,
        recipientUid: 'ALL',
        recipientName: `Tutti gli studenti (${ctx.miurCode})`,
        recipientCode: ctx.miurCode,
        category: 'tournament_published',
        priority: 'info',
        title: `Nuovo Torneo: ${tournament.title}`,
        message: `${disciplineNames[tournament.discipline] || tournament.discipline} · ${tournament.eventDate} (${tournament.location}) — ${tournament.maxPlayers} posti disponibili. Quota € ${tournament.entryFeeEur.toFixed(2)} o Wild-Card ${tournament.wildcardCostQnt} $QNT.`,
        actionTab: 'campus',
        relatedId: tournament.id,
        senderUid: ctx.uid,
        senderName: ctx.displayName,
        senderRole: ctx.committeeRole || 'coordinator',
      }).catch(() => undefined);

      return NextResponse.json({ success: true, tournament }, { status: 201, headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 2: JOIN TOURNAMENT (Same School, ACID Wild-Card QNT deduction)
    // -----------------------------------------------------------------------
    if (data.action === 'join') {
      const banDenied = requireNotCampusBanned(ctx, rl.headers);
      if (banDenied) return banDenied;

      const trnRef = adminDb.collection('school_tournaments').doc(data.tournamentId);
      const userRef = adminDb.collection('users').doc(ctx.uid);
      const txId = `tx-wildcard-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const userTxRef = userRef.collection('transactions').doc(txId);

      const result = await adminDb.runTransaction(async (tx) => {
        const [trnSnap, userSnap] = await Promise.all([tx.get(trnRef), tx.get(userRef)]);
        if (!trnSnap.exists) throw new Error('TOURNAMENT_NOT_FOUND');

        const trn = trnSnap.data() as SchoolTournament;
        if (trn.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');
        if (trn.status !== 'open') throw new Error('TOURNAMENT_NOT_OPEN');

        const participants = Array.isArray(trn.participants) ? trn.participants : [];
        if (participants.some((p) => p.uid === ctx.uid)) {
          throw new Error('ALREADY_JOINED');
        }
        if (participants.length >= trn.maxPlayers) {
          throw new Error('TOURNAMENT_FULL');
        }

        let newBalance: number | undefined;
        let txRecord: Record<string, unknown> | undefined;

        if (data.useWildcardQnt) {
          const userDoc = userSnap.exists ? (userSnap.data() as { qntTokens?: number }) : {};
          const currentBalance =
            typeof userDoc.qntTokens === 'number' && Number.isFinite(userDoc.qntTokens)
              ? userDoc.qntTokens
              : 0;
          const cost = Math.max(0, Math.round(trn.wildcardCostQnt || 250));
          if (currentBalance < cost) {
            throw new Error(`INSUFFICIENT_QNT:${currentBalance}:${cost}`);
          }
          newBalance = currentBalance - cost;
          txRecord = {
            id: txId,
            type: 'debit',
            amount: cost,
            reason: `Pass Wild-Card Torneo: ${trn.title}`,
            balanceAfter: newBalance,
            itemId: trn.id,
            counterparty: ctx.schoolName,
            timestamp: now,
            serverAuthoritative: true,
          };
          tx.set(userRef, { qntTokens: newBalance }, { merge: true });
          tx.set(userTxRef, txRecord);
        }

        const participant: TournamentParticipant = {
          uid: ctx.uid,
          displayName: ctx.displayName,
          className: (data.className || ctx.className || 'Istituto').slice(0, 32),
          userCode: ctx.userCode,
          feePaid: data.useWildcardQnt,
          paymentStatus: data.useWildcardQnt ? 'wildcard_qnt' : 'pending_cash',
          ...(data.useWildcardQnt ? { wildcardQntSpent: trn.wildcardCostQnt, seeded: true } : {}),
          waiverApproved: ctx.waiverApproved,
          joinedAt: now,
        };

        const updatedParticipants = [...participants, participant];
        tx.update(trnRef, { participants: updatedParticipants });

        return {
          participant,
          newBalance,
          transaction: txRecord,
          tournamentTitle: trn.title,
          wildcardCost: trn.wildcardCostQnt,
        };
      });

      if (data.useWildcardQnt) {
        await createCampusNotice({
          miurCode: ctx.miurCode,
          recipientUid: ctx.uid,
          recipientName: ctx.displayName,
          recipientCode: ctx.userCode,
          category: 'fee_accepted',
          priority: 'info',
          title: `Wild-Card riscattata: ${result.tournamentTitle}`,
          message: `Hai riscattato il Pass Wild-Card (${result.wildcardCost} $QNT). Sei iscritto ufficialmente come testa di serie!`,
          actionTab: 'campus',
          relatedId: data.tournamentId,
          senderUid: ctx.uid,
          senderName: 'Regia Tornei Quantaly',
        }).catch(() => undefined);
      }

      return NextResponse.json({ success: true, ...result }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 3: GENERATE BRACKET (Committee Only, Server-Side CSPRNG Draw)
    // -----------------------------------------------------------------------
    if (data.action === 'generate_bracket') {
      const denied = await requireCommitteePass(req, ctx, rl.headers);
      if (denied) return denied;

      const trnRef = adminDb.collection('school_tournaments').doc(data.tournamentId);
      const trnSnap = await trnRef.get();
      if (!trnSnap.exists) {
        return NextResponse.json({ error: 'Torneo non trovato.' }, { status: 404, headers: rl.headers });
      }
      const trn = trnSnap.data() as SchoolTournament;
      if (trn.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }
      if (!trn.participants || trn.participants.length < 2) {
        return NextResponse.json(
          { error: 'Servono almeno 2 giocatori iscritti per generare il tabellone.' },
          { status: 400, headers: rl.headers }
        );
      }

      const bracketMatches = buildSingleEliminationBracket(trn.participants, trn.maxPlayers);
      await trnRef.update({
        status: 'ongoing',
        bracketMatches,
      });

      return NextResponse.json({ success: true, bracketMatches }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 4: ADVANCE MATCH (Committee Only, Awards Podium QNT on Final)
    // -----------------------------------------------------------------------
    if (data.action === 'advance_match') {
      const denied = await requireCommitteePass(req, ctx, rl.headers);
      if (denied) return denied;

      const trnRef = adminDb.collection('school_tournaments').doc(data.tournamentId);

      const outcome = await adminDb.runTransaction(async (tx) => {
        const trnSnap = await tx.get(trnRef);
        if (!trnSnap.exists) throw new Error('TOURNAMENT_NOT_FOUND');

        const trn = trnSnap.data() as SchoolTournament;
        if (trn.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');
        if (trn.status === 'completed') throw new Error('TOURNAMENT_ALREADY_COMPLETED');

        const matches = [...(trn.bracketMatches || [])];
        const idx = matches.findIndex((m) => m.id === data.matchId);
        if (idx === -1) throw new Error('MATCH_NOT_FOUND');

        const current = { ...matches[idx] };
        if (!current.playerA || !current.playerB) throw new Error('MATCH_NOT_READY');
        if (
          data.winnerUid !== current.playerA.uid &&
          data.winnerUid !== current.playerB.uid
        ) {
          throw new Error('INVALID_WINNER');
        }

        const winnerSlot: BracketPlayerSlot =
          current.playerA.uid === data.winnerUid ? current.playerA : current.playerB;
        const runnerUpSlot: BracketPlayerSlot =
          current.playerA.uid === data.winnerUid ? current.playerB : current.playerA;

        current.scoreA = data.scoreA;
        current.scoreB = data.scoreB;
        current.winnerUid = winnerSlot.uid;
        current.status = 'completed';
        matches[idx] = current;

        const maxRound = Math.max(...matches.map((m) => m.round));
        let nextStatus: CampusTournamentStatus = trn.status;
        let podium = trn.podium;

        if (current.round < maxRound) {
          const nextMatchIndex = Math.floor(current.matchIndex / 2);
          const nextIdx = matches.findIndex(
            (m) => m.round === current.round + 1 && m.matchIndex === nextMatchIndex
          );
          if (nextIdx !== -1) {
            const nextMatch = { ...matches[nextIdx] };
            if (current.matchIndex % 2 === 0) nextMatch.playerA = winnerSlot;
            else nextMatch.playerB = winnerSlot;
            if (nextMatch.playerA && nextMatch.playerB && !nextMatch.winnerUid) {
              nextMatch.status = 'ready';
            }
            matches[nextIdx] = nextMatch;
          }
        } else {
          // Final completed — compute podium & credit QNT rewards atomically!
          nextStatus = 'completed';
          const semifinalLosers: BracketPlayerSlot[] = [];
          if (maxRound >= 2) {
            matches
              .filter((m) => m.round === maxRound - 1 && m.winnerUid)
              .forEach((semi) => {
                if (semi.playerA && semi.playerA.uid !== semi.winnerUid && !semi.playerA.isBye) {
                  semifinalLosers.push(semi.playerA);
                }
                if (semi.playerB && semi.playerB.uid !== semi.winnerUid && !semi.playerB.isBye) {
                  semifinalLosers.push(semi.playerB);
                }
              });
          }

          const thirdSlot = semifinalLosers[0];
          podium = {
            firstUid: winnerSlot.uid,
            firstName: winnerSlot.displayName,
            secondUid: !runnerUpSlot.isBye ? runnerUpSlot.uid : undefined,
            secondName: !runnerUpSlot.isBye ? runnerUpSlot.displayName : undefined,
            thirdUid: thirdSlot?.uid,
            thirdName: thirdSlot?.displayName,
          };

          const awardList: Array<{ uid: string; reward: number; label: string }> = [
            { uid: winnerSlot.uid, reward: PODIUM_REWARDS.first, label: `1° Posto Torneo ${trn.title}` },
          ];
          if (runnerUpSlot && !runnerUpSlot.isBye) {
            awardList.push({
              uid: runnerUpSlot.uid,
              reward: PODIUM_REWARDS.second,
              label: `2° Posto Torneo ${trn.title}`,
            });
          }
          if (thirdSlot && !thirdSlot.isBye) {
            awardList.push({
              uid: thirdSlot.uid,
              reward: PODIUM_REWARDS.third,
              label: `3° Posto Torneo ${trn.title}`,
            });
          }

          // Read all podium user docs first (Firestore transaction read-before-write rule)
          const podiumSnaps = await Promise.all(
            awardList.map((a) => tx.get(adminDb.collection('users').doc(a.uid)))
          );

          awardList.forEach((award, i) => {
            const snap = podiumSnaps[i];
            if (!snap.exists) return;
            const prevTokens =
              typeof (snap.data() as { qntTokens?: number })?.qntTokens === 'number'
                ? ((snap.data() as { qntTokens?: number }).qntTokens as number)
                : 0;
            const nextTokens = prevTokens + award.reward;
            const rewardTxId = `tx-trn-${Date.now()}-${i}-${crypto.randomBytes(2).toString('hex')}`;
            const userRef = adminDb.collection('users').doc(award.uid);
            tx.set(userRef, { qntTokens: nextTokens }, { merge: true });
            tx.set(userRef.collection('transactions').doc(rewardTxId), {
              id: rewardTxId,
              type: 'credit',
              amount: award.reward,
              reason: award.label,
              balanceAfter: nextTokens,
              itemId: trn.id,
              counterparty: ctx.schoolName,
              timestamp: now,
              serverAuthoritative: true,
            });
          });
        }

        tx.update(trnRef, {
          status: nextStatus,
          bracketMatches: matches,
          ...(podium ? { podium } : {}),
        });

        return { status: nextStatus, bracketMatches: matches, podium };
      });

      return NextResponse.json({ success: true, ...outcome }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 5: CONFIRM CASH FEE €5.00 (Committee/Treasurer Only + Atomic Ledger)
    // -----------------------------------------------------------------------
    if (data.action === 'confirm_fee') {
      const denied = await requireCommitteePass(req, ctx, rl.headers);
      if (denied) return denied;

      const trnRef = adminDb.collection('school_tournaments').doc(data.tournamentId);
      const ledgerId = `tr-fee-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const ledgerRef = adminDb.collection('school_treasury_ledger').doc(ledgerId);

      const feeResult = await adminDb.runTransaction(async (tx) => {
        const trnSnap = await tx.get(trnRef);
        if (!trnSnap.exists) throw new Error('TOURNAMENT_NOT_FOUND');

        const trn = trnSnap.data() as SchoolTournament;
        if (trn.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');
        if (trn.status === 'revoked') throw new Error('TOURNAMENT_REVOKED');

        const participants = [...(trn.participants || [])];
        const pIdx = participants.findIndex((p) => p.uid === data.participantUid);
        if (pIdx === -1) throw new Error('PARTICIPANT_NOT_FOUND');

        if (participants[pIdx].feePaid) {
          throw new Error('FEE_ALREADY_CONFIRMED');
        }

        participants[pIdx] = {
          ...participants[pIdx],
          feePaid: true,
          paymentStatus: 'paid_cash',
        };

        const entry: TreasuryLedgerEntry = {
          id: ledgerId,
          miurCode: ctx.miurCode,
          type: 'income',
          category: 'quota_torneo',
          amountEur: Math.round((trn.entryFeeEur || 5) * 100) / 100,
          description: `Quota iscrizione ${trn.title} — ${participants[pIdx].displayName} (${participants[pIdx].userCode})`,
          receiptRef: `QUOTA-${participants[pIdx].userCode}`,
          tournamentId: trn.id,
          recordedByUid: ctx.uid,
          recordedByName: ctx.displayName,
          createdAt: now,
        };

        tx.update(trnRef, { participants });
        tx.set(ledgerRef, entry);

        return { participant: participants[pIdx], ledgerEntry: entry, tournamentTitle: trn.title };
      });

      await createCampusNotice({
        miurCode: ctx.miurCode,
        recipientUid: feeResult.participant.uid,
        recipientName: feeResult.participant.displayName,
        recipientCode: feeResult.participant.userCode,
        category: 'fee_accepted',
        priority: 'info',
        title: `Quota accettata (€ ${feeResult.ledgerEntry.amountEur.toFixed(2)})`,
        message: `Il Tesoriere ${ctx.displayName} ha registrato la tua quota per «${feeResult.tournamentTitle}». Ricevuta ${feeResult.ledgerEntry.receiptRef} — sei confermato nel tabellone!`,
        actionTab: 'campus',
        relatedId: data.tournamentId,
        senderUid: ctx.uid,
        senderName: ctx.displayName,
        senderRole: ctx.committeeRole || 'treasurer',
      }).catch(() => undefined);

      return NextResponse.json({ success: true, ...feeResult }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 6: REVOKE / UNDO CONFIRMED CASH FEE (Append-Only Audit Reversal)
    // -----------------------------------------------------------------------
    if (data.action === 'revoke_fee') {
      const denied = await requireCommitteePass(req, ctx, rl.headers);
      if (denied) return denied;

      const trnRef = adminDb.collection('school_tournaments').doc(data.tournamentId);
      const ledgerId = `tr-revfee-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const ledgerRef = adminDb.collection('school_treasury_ledger').doc(ledgerId);
      const revokeReason = data.reason?.trim() || 'Storno quota registrato dal Tesoriere';

      const undoResult = await adminDb.runTransaction(async (tx) => {
        const trnSnap = await tx.get(trnRef);
        if (!trnSnap.exists) throw new Error('TOURNAMENT_NOT_FOUND');

        const trn = trnSnap.data() as SchoolTournament;
        if (trn.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');

        const participants = [...(trn.participants || [])];
        const pIdx = participants.findIndex((p) => p.uid === data.participantUid);
        if (pIdx === -1) throw new Error('PARTICIPANT_NOT_FOUND');

        if (!participants[pIdx].feePaid || participants[pIdx].paymentStatus !== 'paid_cash') {
          throw new Error('FEE_NOT_PAID_CASH');
        }

        participants[pIdx] = {
          ...participants[pIdx],
          feePaid: false,
          paymentStatus: 'pending_cash',
        };

        const entry: TreasuryLedgerEntry = {
          id: ledgerId,
          miurCode: ctx.miurCode,
          type: 'expense',
          category: 'quota_torneo',
          amountEur: Math.round((trn.entryFeeEur || 5) * 100) / 100,
          description: `Storno quota ${trn.title} — ${participants[pIdx].displayName} (${participants[pIdx].userCode}): ${revokeReason}`,
          receiptRef: `STORNO-${participants[pIdx].userCode}`,
          tournamentId: trn.id,
          recordedByUid: ctx.uid,
          recordedByName: ctx.displayName,
          createdAt: now,
        };

        tx.update(trnRef, { participants });
        tx.set(ledgerRef, entry);

        return { participant: participants[pIdx], ledgerEntry: entry, tournamentTitle: trn.title };
      });

      await createCampusNotice({
        miurCode: ctx.miurCode,
        recipientUid: undoResult.participant.uid,
        recipientName: undoResult.participant.displayName,
        recipientCode: undoResult.participant.userCode,
        category: 'fee_revoked',
        priority: 'action_required',
        title: `Quota annullata: ${undoResult.tournamentTitle}`,
        message: `La conferma della quota € ${undoResult.ledgerEntry.amountEur.toFixed(2)} è stata stornata da ${ctx.displayName} (${revokeReason}). Stato attuale: da regolarizzare al banco Tesoreria.`,
        actionTab: 'campus',
        relatedId: data.tournamentId,
        senderUid: ctx.uid,
        senderName: ctx.displayName,
        senderRole: ctx.committeeRole || 'treasurer',
      }).catch(() => undefined);

      return NextResponse.json({ success: true, ...undoResult }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 7: REVOKE TOURNAMENT (Atomic Wild-Card QNT Refunds + School Notice)
    // -----------------------------------------------------------------------
    if (data.action === 'revoke_tournament') {
      const denied = await requireCommitteePass(req, ctx, rl.headers);
      if (denied) return denied;

      const trnRef = adminDb.collection('school_tournaments').doc(data.tournamentId);

      const revokeResult = await adminDb.runTransaction(async (tx) => {
        const trnSnap = await tx.get(trnRef);
        if (!trnSnap.exists) throw new Error('TOURNAMENT_NOT_FOUND');

        const trn = trnSnap.data() as SchoolTournament;
        if (trn.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');
        if (trn.status === 'revoked') throw new Error('TOURNAMENT_ALREADY_REVOKED');

        const participants = Array.isArray(trn.participants) ? [...trn.participants] : [];
        const wildcardParticipants = participants.filter(
          (p) => p.paymentStatus === 'wildcard_qnt' && typeof p.wildcardQntSpent === 'number' && p.wildcardQntSpent > 0
        );

        const userSnaps = await Promise.all(
          wildcardParticipants.map((p) => tx.get(adminDb.collection('users').doc(p.uid)))
        );

        let refundedCount = 0;
        let totalQntRefunded = 0;

        wildcardParticipants.forEach((p, idx) => {
          const snap = userSnaps[idx];
          const refundAmount = Math.max(0, Math.round(p.wildcardQntSpent || 0));
          if (!snap.exists || refundAmount <= 0) return;

          const prevTokens =
            typeof (snap.data() as { qntTokens?: number })?.qntTokens === 'number'
              ? ((snap.data() as { qntTokens?: number }).qntTokens as number)
              : 0;
          const nextTokens = prevTokens + refundAmount;
          const refundTxId = `tx-revtrn-${Date.now()}-${idx}-${crypto.randomBytes(2).toString('hex')}`;
          const userRef = adminDb.collection('users').doc(p.uid);

          tx.set(userRef, { qntTokens: nextTokens }, { merge: true });
          tx.set(userRef.collection('transactions').doc(refundTxId), {
            id: refundTxId,
            type: 'credit',
            amount: refundAmount,
            reason: `Rimborso Wild-Card torneo revocato: ${trn.title}`,
            balanceAfter: nextTokens,
            itemId: trn.id,
            counterparty: ctx.schoolName,
            timestamp: now,
            serverAuthoritative: true,
          });
          refundedCount++;
          totalQntRefunded += refundAmount;
        });

        const updatedParticipants = participants.map((p) =>
          p.paymentStatus === 'wildcard_qnt' && p.wildcardQntSpent
            ? { ...p, wildcardQntSpent: 0 }
            : p
        );

        tx.update(trnRef, {
          status: 'revoked',
          participants: updatedParticipants,
          revokedAt: now,
          revokedReason: data.reason,
          revokedByUid: ctx.uid,
          revokedByName: ctx.displayName,
        });

        return {
          tournamentTitle: trn.title,
          refundedCount,
          totalQntRefunded,
        };
      });

      await createCampusNotice({
        miurCode: ctx.miurCode,
        recipientUid: 'ALL',
        recipientName: `Tutti gli studenti (${ctx.miurCode})`,
        recipientCode: ctx.miurCode,
        category: 'tournament_revoked',
        priority: 'action_required',
        title: `Torneo revocato: ${revokeResult.tournamentTitle}`,
        message: `${ctx.displayName} ha revocato questo torneo. Motivo: ${data.reason}.${
          revokeResult.refundedCount > 0
            ? ` I ${revokeResult.totalQntRefunded} $QNT delle Wild-Card sono stati rimborsati automaticamente.`
            : ''
        }`,
        actionTab: 'campus',
        relatedId: data.tournamentId,
        senderUid: ctx.uid,
        senderName: ctx.displayName,
        senderRole: ctx.committeeRole || 'coordinator',
      }).catch(() => undefined);

      return NextResponse.json({ success: true, ...revokeResult }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 8: RESTORE REVOKED TOURNAMENT (Undo Tournament Revocation)
    // -----------------------------------------------------------------------
    const denied = await requireCommitteePass(req, ctx, rl.headers);
    if (denied) return denied;

    const restoreRef = adminDb.collection('school_tournaments').doc(data.tournamentId);
    const restoreResult = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(restoreRef);
      if (!snap.exists) throw new Error('TOURNAMENT_NOT_FOUND');
      const trn = snap.data() as SchoolTournament;
      if (trn.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');
      if (trn.status !== 'revoked') throw new Error('TOURNAMENT_NOT_REVOKED');

      const restoredStatus: CampusTournamentStatus =
        Array.isArray(trn.bracketMatches) && trn.bracketMatches.length > 0 ? 'ongoing' : 'open';

      tx.update(restoreRef, {
        status: restoredStatus,
        revokedAt: FieldValue.delete(),
        revokedReason: FieldValue.delete(),
        revokedByUid: FieldValue.delete(),
        revokedByName: FieldValue.delete(),
      });

      return { tournamentTitle: trn.title, status: restoredStatus };
    });

    await createCampusNotice({
      miurCode: ctx.miurCode,
      recipientUid: 'ALL',
      recipientName: `Tutti gli studenti (${ctx.miurCode})`,
      recipientCode: ctx.miurCode,
      category: 'tournament_published',
      priority: 'info',
      title: `Torneo ripristinato: ${restoreResult.tournamentTitle}`,
      message: `${ctx.displayName} ha riattivato il torneo «${restoreResult.tournamentTitle}». Puoi nuovamente consultare il tabellone o iscriverti dal Polo Studentesco.`,
      actionTab: 'campus',
      relatedId: data.tournamentId,
      senderUid: ctx.uid,
      senderName: ctx.displayName,
      senderRole: ctx.committeeRole || 'coordinator',
    }).catch(() => undefined);

    return NextResponse.json({ success: true, ...restoreResult }, { headers: rl.headers });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'TOURNAMENT_NOT_FOUND') {
      return NextResponse.json({ error: 'Torneo non trovato.' }, { status: 404, headers: rl.headers });
    }
    if (msg === 'CROSS_TENANT_FORBIDDEN') {
      return NextResponse.json({ error: 'Operazione non consentita fuori dal tuo istituto.' }, { status: 403, headers: rl.headers });
    }
    if (msg === 'TOURNAMENT_NOT_OPEN') {
      return NextResponse.json({ error: 'Le iscrizioni per questo torneo sono chiuse.' }, { status: 400, headers: rl.headers });
    }
    if (msg === 'TOURNAMENT_REVOKED' || msg === 'TOURNAMENT_ALREADY_REVOKED') {
      return NextResponse.json({ error: 'Questo torneo è già stato revocato.' }, { status: 409, headers: rl.headers });
    }
    if (msg === 'TOURNAMENT_NOT_REVOKED') {
      return NextResponse.json({ error: 'Solo un torneo revocato può essere ripristinato.' }, { status: 400, headers: rl.headers });
    }
    if (msg === 'ALREADY_JOINED') {
      return NextResponse.json({ error: 'Sei già iscritto a questo torneo.' }, { status: 409, headers: rl.headers });
    }
    if (msg === 'TOURNAMENT_FULL') {
      return NextResponse.json({ error: 'Posti esauriti per questo torneo.' }, { status: 400, headers: rl.headers });
    }
    if (msg.startsWith('INSUFFICIENT_QNT:')) {
      const [, live, cost] = msg.split(':');
      return NextResponse.json(
        { error: `Crediti $QNT insufficienti per Wild-Card: hai ${live} $QNT, servono ${cost} $QNT.` },
        { status: 400, headers: rl.headers }
      );
    }
    if (msg === 'FEE_ALREADY_CONFIRMED') {
      return NextResponse.json({ error: 'Quota già confermata e registrata in cassa.' }, { status: 409, headers: rl.headers });
    }
    if (msg === 'FEE_NOT_PAID_CASH') {
      return NextResponse.json({ error: 'Solo una quota contanti già confermata può essere stornata.' }, { status: 400, headers: rl.headers });
    }
    if (msg === 'PARTICIPANT_NOT_FOUND' || msg === 'MATCH_NOT_FOUND') {
      return NextResponse.json({ error: 'Elemento non trovato nel torneo.' }, { status: 404, headers: rl.headers });
    }
    if (msg === 'MATCH_NOT_READY' || msg === 'INVALID_WINNER' || msg === 'TOURNAMENT_ALREADY_COMPLETED') {
      return NextResponse.json({ error: 'Stato match non valido per avanzamento.' }, { status: 400, headers: rl.headers });
    }

    return handleCampusApiError(error, rl.headers);
  }
}
