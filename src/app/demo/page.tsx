'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, QrCode, ArrowRight, ShieldCheck, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';

export default function DemoPage() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'completed'>('idle');
  const [tokens, setTokens] = useState(120);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Initialize Canvas Particles
  useEffect(() => {
    if (status !== 'loading') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas dimensions
    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Particle System
    const particles: any[] = [];
    const colors = ['#06b6d4', '#8b5cf6', '#3b82f6']; // Cyan, Purple, Blue
    
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    for (let i = 0; i < 250; i++) {
      particles.push({
        x: centerX,
        y: centerY,
        vx: (Math.random() - 0.5) * (Math.random() * 20 + 5),
        vy: (Math.random() - 0.5) * (Math.random() * 20 + 5),
        radius: Math.random() * 3 + 1,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 1,
        decay: Math.random() * 0.02 + 0.01
      });
    }

    const render = () => {
      // Clear with slight trailing effect
      ctx.fillStyle = 'rgba(5, 7, 16, 0.2)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      let allDead = true;

      particles.forEach(p => {
        if (p.life <= 0) return;
        allDead = false;

        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        
        // Add some gravity/drag
        p.vx *= 0.98;
        p.vy *= 0.98;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${hexToRgb(p.color)}, ${p.life})`;
        ctx.shadowBlur = 15;
        ctx.shadowColor = p.color;
        ctx.fill();
      });

      if (!allDead) {
        animationFrameRef.current = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [status]);

  // Helper for Hex to RGB conversion
  const hexToRgb = (hex: string) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? 
      `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` 
      : '0,0,0';
  };

  const showFallbackNotification = () => {
    if ('Notification' in window) {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          new Notification('Potenza Quantaly Attivata! ⚡', {
            body: 'Hai sbloccato 12850 QNT. Benvenuto nel futuro dell\'apprendimento.',
            icon: '/favicon.ico'
          });
        }
      });
    }
  };

  const handleActivate = async () => {
    if (status !== 'idle') return;
    setStatus('loading');
    
    // Animate token counter
    const tokenInterval = setInterval(() => {
      setTokens(prev => {
        const next = prev + Math.floor(Math.random() * 500 + 100);
        return next > 12850 ? 12850 : next;
      });
    }, 50);

    // 1.5s: Trigger Push Notification
    setTimeout(async () => {
      try {
        const res = await fetch('/api/demo-notify', { method: 'POST' });
        const data = await res.json();
        
        // Se non abbiamo FCM admin configurato (fcmConfigured: false), usiamo il fallback nativo
        if (!data.fcmConfigured) {
          showFallbackNotification();
        }
      } catch (err) {
        console.error('Error triggering push:', err);
        showFallbackNotification();
      }
    }, 1500);

    // 2.5s: Complete UI
    setTimeout(() => {
      clearInterval(tokenInterval);
      setTokens(12850);
      setStatus('completed');
    }, 2500);
  };

  return (
    <div className="relative min-h-screen bg-[#050710] flex items-center justify-center overflow-hidden font-sans text-white">
      {/* Particle Canvas */}
      <canvas 
        ref={canvasRef} 
        className="absolute inset-0 z-0 pointer-events-none"
      />
      
      {/* Ambient Glows */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none" />

      <AnimatePresence mode="wait">
        {status === 'idle' || status === 'loading' ? (
          <motion.div 
            key="activate-card"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05, filter: 'blur(10px)' }}
            transition={{ duration: 0.5, ease: "easeInOut" }}
            className="z-10 flex flex-col items-center justify-center"
          >
            <button
              onClick={handleActivate}
              disabled={status === 'loading'}
              className={`
                relative px-12 py-6 rounded-2xl text-2xl font-black tracking-widest uppercase
                transition-all duration-300
                ${status === 'loading' 
                  ? 'bg-cyan-900/50 text-cyan-400 border border-cyan-800 scale-95 opacity-80 cursor-wait' 
                  : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 hover:scale-105 active:scale-95 glow-cyan shadow-[0_0_15px_rgba(6,182,212,0.7)]'
                }
              `}
              style={status !== 'loading' ? { filter: 'drop-shadow(0 0 15px rgba(6, 182, 212, 0.7))' } : {}}
            >
              <span className="flex items-center gap-3">
                {status === 'loading' ? 'Inizializzazione...' : 'ATTIVA LA POTENZA'}
                <Zap className={`w-8 h-8 ${status === 'loading' ? 'animate-pulse text-cyan-400' : 'text-slate-950'}`} />
              </span>
            </button>
            
            {status === 'loading' && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-12 text-center"
              >
                <div className="text-sm font-mono text-cyan-500/70 mb-2 uppercase tracking-widest">
                  Neural Sync in corso...
                </div>
                <div className="text-4xl font-black text-white glow-cyan font-mono">
                  {tokens.toLocaleString()} QNT
                </div>
              </motion.div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="completed-card"
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', damping: 20, stiffness: 100 }}
            className="z-10 w-full max-w-lg p-8 rounded-3xl relative overflow-hidden"
            style={{ 
              background: 'rgba(8, 12, 24, 0.6)', 
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(30, 41, 59, 0.8)' 
            }}
          >
            {/* Inner top glow */}
            <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent" />
            
            <div className="flex flex-col items-center text-center space-y-6">
              <div className="w-20 h-20 bg-emerald-500/10 rounded-2xl border border-emerald-500/20 flex items-center justify-center glow-emerald">
                <CheckCircle2 className="w-10 h-10 text-emerald-400" />
              </div>
              
              <div className="space-y-2">
                <h1 className="text-3xl font-black tracking-tight text-white">
                  DEMO COMPLETATA
                </h1>
                <p className="text-slate-400 text-sm max-w-sm mx-auto">
                  La connessione neurale è stabilita. Hai sbloccato il potenziale completo dell'ecosistema Quantaly.
                </p>
              </div>

              {/* Stats Block */}
              <div className="w-full bg-slate-900/50 rounded-2xl border border-slate-800 p-6 flex flex-col items-center justify-center space-y-2">
                <div className="text-xs font-mono text-cyan-500/70 uppercase tracking-widest">
                  Capitale Cognitivo
                </div>
                <div className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400 filter drop-shadow-[0_0_10px_rgba(6,182,212,0.3)]">
                  12.850 QNT
                </div>
                <div className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded-full mt-2">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Zero-Trust Verified
                </div>
              </div>

              {/* Action Area */}
              <div className="w-full flex items-center justify-between gap-4 pt-4 border-t border-slate-800/50">
                <div className="flex items-center gap-4 bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                  <QrCode className="w-10 h-10 text-slate-300" />
                  <div className="text-left">
                    <div className="text-xs text-slate-400">Scansiona per</div>
                    <div className="text-sm font-semibold text-white">Entrare in Piattaforma</div>
                  </div>
                </div>
                <Link href="/">
                  <button className="flex items-center justify-center w-12 h-12 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors glow-cyan shadow-[0_0_15px_rgba(6,182,212,0.5)]">
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
