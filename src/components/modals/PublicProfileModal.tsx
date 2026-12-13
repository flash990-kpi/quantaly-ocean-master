'use client';

import React, { useState, useEffect } from 'react';
import { X, MessageSquare, UserPlus, Clock, Video, Copy, Check } from 'lucide-react';
import type { UserProfile } from '@/types';
import { communityService } from '@/services/communityService';
import { DEFAULT_SCHOOL_NAME } from '@/config/defaults';

interface PublicProfileModalProps {
  targetUser: UserProfile;
  currentUser: UserProfile;
  onClose: () => void;
  onStartChat: (targetUser: UserProfile) => void;
  onSendInvite: (targetUser: UserProfile) => Promise<void> | void;
  onStartCall?: (targetUser: UserProfile) => void;
}

export default function PublicProfileModal({
  targetUser,
  currentUser,
  onClose,
  onStartChat,
  onSendInvite,
  onStartCall,
}: PublicProfileModalProps) {
  const [inviteStatus, setInviteStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingInvite(true);

    communityService
      .getInviteStatus(currentUser.uid, targetUser.uid)
      .then((status) => {
        if (active) setInviteStatus(status);
      })
      .finally(() => {
        if (active) setLoadingInvite(false);
      });

    return () => {
      active = false;
    };
  }, [targetUser.uid, currentUser.uid]);

  const handleSendInviteAction = async () => {
    setIsSending(true);
    try {
      await onSendInvite(targetUser);
      setInviteStatus('pending');
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(targetUser.userCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const roleLabel =
    targetUser.role === 'student'
      ? 'Studente'
      : targetUser.role === 'teacher'
        ? 'Docente'
        : 'Dirigente';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-xl bg-[#141518] border border-[#222429] overflow-hidden flex items-center justify-center flex-shrink-0">
              {targetUser.photoURL ? (
                <img
                  src={targetUser.photoURL}
                  alt={targetUser.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-xl font-bold text-[#FF6B2B]">
                  {targetUser.displayName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {targetUser.displayName}
              </h2>
              <p className="text-xs text-[#9A9DA6] mt-0.5">
                {roleLabel} · {targetUser.displayAge ? `${targetUser.displayAge} anni` : 'Età n.d.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#9A9DA6] hover:text-white hover:bg-[#141518] transition-colors"
            aria-label="Chiudi profilo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <dl className="divide-y divide-[#1E2026] border-y border-[#1E2026] text-sm">
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-[#9A9DA6]">Codice Chat E2EE</dt>
            <dd className="flex items-center gap-2">
              <span className="font-mono font-semibold text-[#FF6B2B]">{targetUser.userCode}</span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="p-1 rounded-md text-[#9A9DA6] hover:text-white hover:bg-[#141518]"
                title="Copia codice utente"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-[#9A9DA6]">Istituto</dt>
            <dd className="font-medium text-white text-right">
              {targetUser.schoolName || DEFAULT_SCHOOL_NAME}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-[#9A9DA6]">Paese e lingua</dt>
            <dd className="font-medium text-white">
              {targetUser.country || 'Italia'} ({targetUser.language || 'IT'})
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-[#9A9DA6]">Punti accumulati</dt>
            <dd className="font-semibold text-[#FF6B2B] tabular-nums">
              {(targetUser.qntTokens ?? 0).toLocaleString('it-IT')} $QNT
            </dd>
          </div>
        </dl>

        {(targetUser.status || targetUser.bio) && (
          <div className="space-y-2 text-xs text-[#CBD5E1] leading-relaxed">
            {targetUser.status && <p className="italic text-[#9A9DA6]">"{targetUser.status}"</p>}
            {targetUser.bio && <p>{targetUser.bio}</p>}
          </div>
        )}

        <div>
          {targetUser.uid === currentUser.uid ? (
            <p className="text-xs text-[#6B6E77] text-center">Questo è il tuo profilo pubblico.</p>
          ) : loadingInvite ? (
            <p className="text-xs text-[#9A9DA6] text-center">Verifica connessione...</p>
          ) : inviteStatus === 'accepted' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onStartChat(targetUser);
                  onClose();
                }}
                className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <MessageSquare className="w-4 h-4" /> Apri Chat
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartCall?.(targetUser);
                  onClose();
                }}
                className="py-2.5 px-3 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Video className="w-4 h-4 text-[#FF6B2B]" /> Google Meet
              </button>
            </div>
          ) : inviteStatus === 'pending' ? (
            <div className="py-2.5 px-3 rounded-xl bg-[#141518] border border-[#222429] text-amber-300 text-xs font-medium flex items-center justify-center gap-2">
              <Clock className="w-4 h-4" />
              <span>Invito inviato, in attesa di accettazione</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSendInviteAction}
              disabled={isSending}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isSending ? 'Invio in corso...' : 'Invia richiesta di connessione'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
