'use client';

import React, { useState } from 'react';
import { X, Download, Share2, Check, Trophy } from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';

interface AwardsShareCardModalProps {
  open: boolean;
  onClose: () => void;
  schoolName: string;
  subjectLabel: string;
  accuracy: number;
  scoreTokens: number;
  correctCount: number;
  totalQuestions: number;
}

type CardFormat = 'story' | 'square';

function renderCardToBlob(params: {
  format: CardFormat;
  schoolName: string;
  subjectLabel: string;
  accuracy: number;
  scoreTokens: number;
  correctCount: number;
  totalQuestions: number;
}): Promise<Blob | null> {
  return new Promise((resolve) => {
    const isStory = params.format === 'story';
    const width = 1080;
    const height = isStory ? 1920 : 1080;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }

    // Pure Obsidian canvas
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    // Subtle warm copper radial glow at top right
    const grad = ctx.createRadialGradient(width * 0.85, height * 0.14, 30, width * 0.85, height * 0.14, width * 0.72);
    grad.addColorStop(0, 'rgba(255, 107, 43, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle inset frame
    const pad = 76;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, 44);
    ctx.stroke();

    // Header
    ctx.fillStyle = '#FF6B2B';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('QUANTALY AWARDS', pad + 64, pad + 102);

    ctx.fillStyle = '#8E8E93';
    ctx.font = '500 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(params.subjectLabel, pad + 64, pad + 148);

    // Hero Accuracy Metric
    const centerY = isStory ? height * 0.44 : height * 0.48;
    ctx.fillStyle = '#F5F5F7';
    ctx.font = '800 184px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${params.accuracy}%`, pad + 64, centerY);

    ctx.fillStyle = '#8E8E93';
    ctx.font = '500 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Accuratezza certificata · ${params.correctCount} su ${params.totalQuestions} risposte corrette`,
      pad + 64,
      centerY + 62
    );

    // Score block
    const scoreY = isStory ? centerY + 210 : centerY + 170;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.roundRect(pad + 64, scoreY - 58, width - (pad + 64) * 2, 148, 28);
    ctx.fill();

    ctx.fillStyle = '#8E8E93';
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('PUNTEGGIO CERTIFICATO', pad + 104, scoreY - 6);

    ctx.fillStyle = '#FF6B2B';
    ctx.font = '800 58px system-ui, -apple-system, sans-serif';
    ctx.fillText(`+${params.scoreTokens.toLocaleString('it-IT')} Crediti QNT`, pad + 104, scoreY + 60);

    // Footer (No email or personal PII — school name + brand signature only)
    const footerY = height - pad - 120;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.moveTo(pad + 64, footerY - 36);
    ctx.lineTo(width - pad - 64, footerY - 36);
    ctx.stroke();

    ctx.fillStyle = '#F5F5F7';
    ctx.font = '600 28px system-ui, -apple-system, sans-serif';
    const cleanSchool = (params.schoolName || 'Istituto Quantaly').slice(0, 42);
    ctx.fillText(cleanSchool, pad + 64, footerY + 14);

    ctx.fillStyle = '#8E8E93';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('Studiato su Quantaly · quantaly.it', pad + 64, footerY + 56);

    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export default function AwardsShareCardModal({
  open,
  onClose,
  schoolName,
  subjectLabel,
  accuracy,
  scoreTokens,
  correctCount,
  totalQuestions,
}: AwardsShareCardModalProps) {
  const [format, setFormat] = useState<CardFormat>('story');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const handleDownload = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const blob = await renderCardToBlob({
        format,
        schoolName,
        subjectLabel,
        accuracy,
        scoreTokens,
        correctCount,
        totalQuestions,
      });
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Quantaly_Awards_${format === 'story' ? '9x16' : '1x1'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback('Card PNG scaricata');
    } finally {
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const blob = await renderCardToBlob({
        format,
        schoolName,
        subjectLabel,
        accuracy,
        scoreTokens,
        correctCount,
        totalQuestions,
      });
      const file = blob
        ? new File([blob], `Quantaly_Awards_${format}.png`, { type: 'image/png' })
        : null;

      if (
        typeof navigator !== 'undefined' &&
        'share' in navigator &&
        file &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: 'Il mio risultato su Quantaly Awards',
          text: `${accuracy}% di accuratezza su Quantaly Awards (+${scoreTokens} Crediti QNT) · Studiato su Quantaly`,
          files: [file],
        });
        setFeedback('Condiviso');
        return;
      }

      if (typeof navigator !== 'undefined' && 'share' in navigator) {
        await navigator.share({
          title: 'Il mio risultato su Quantaly Awards',
          text: `${accuracy}% di accuratezza (${correctCount}/${totalQuestions}) e +${scoreTokens} Crediti QNT su Quantaly Awards · Studiato su Quantaly`,
        });
        setFeedback('Condiviso');
        return;
      }

      await handleDownload();
    } catch {
      // User cancelled share sheet
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="awards-share-title"
    >
      <div className="w-full max-w-lg bg-[#0D0E10] border border-white/[0.1] rounded-3xl p-5 sm:p-6 space-y-5 my-auto">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 id="awards-share-title" className="font-display text-lg font-bold text-[#F5F5F7]">
              Condividi il risultato
            </h3>
            <p className="text-xs text-[#8E8E93]">
              Card pulita senza email né dati personali · pronta per Stories o TikTok.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra condivisione"
            className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#8E8E93] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format Toggle */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#050506] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setFormat('story')}
            className={`min-h-[38px] rounded-full text-xs font-semibold transition-colors ${
              format === 'story' ? 'bg-white text-[#050506]' : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            Stories / TikTok (9:16)
          </button>
          <button
            type="button"
            onClick={() => setFormat('square')}
            className={`min-h-[38px] rounded-full text-xs font-semibold transition-colors ${
              format === 'square' ? 'bg-white text-[#050506]' : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            Quadrato (1:1)
          </button>
        </div>

        {/* Live Minimalist Obsidian Preview */}
        <div className="flex justify-center">
          <div
            className={`relative overflow-hidden bg-[#000000] border border-white/[0.14] rounded-3xl p-6 flex flex-col justify-between transition-all ${
              format === 'story' ? 'w-[240px] h-[426px]' : 'w-[300px] h-[300px]'
            }`}
          >
            <div
              className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full opacity-25 blur-2xl"
              style={{ background: '#FF6B2B' }}
            />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <img
                  src={APP_LOGO_PATH}
                  alt="Quantaly"
                  className="w-6 h-6 rounded-md object-cover border border-white/[0.12]"
                />
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF6B2B]">
                  Quantaly Awards
                </span>
              </div>
              <Trophy className="w-4 h-4 text-[#FF6B2B]" />
            </div>

            <div className="relative z-10 space-y-2 my-auto">
              <p className="text-[11px] text-[#8E8E93]">{subjectLabel}</p>
              <p className="font-display text-5xl font-bold text-[#F5F5F7] tabular-nums tracking-tight leading-none">
                {accuracy}%
              </p>
              <p className="text-xs text-[#8E8E93] tabular-nums">
                {correctCount}/{totalQuestions} risposte verificate
              </p>
              <div className="pt-2">
                <p className="font-display text-lg font-bold text-[#FF6B2B] tabular-nums">
                  +{scoreTokens.toLocaleString('it-IT')} Crediti QNT
                </p>
              </div>
            </div>

            <div className="relative z-10 pt-3 border-t border-white/[0.1] space-y-0.5">
              <p className="text-xs font-semibold text-[#F5F5F7] truncate">{schoolName}</p>
              <p className="text-[10px] text-[#8E8E93]">Studiato su Quantaly</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          {feedback && (
            <span className="text-xs text-emerald-400 flex items-center gap-1 mr-auto">
              <Check className="w-3.5 h-3.5" /> {feedback}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={busy}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#141518] hover:bg-[#1C1E24] border border-white/[0.12] text-xs font-semibold text-[#F5F5F7] flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Scarica PNG</span>
          </button>
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            disabled={busy}
            className="min-h-[44px] px-5 py-2 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Condividi ora</span>
          </button>
        </div>
      </div>
    </div>
  );
}
