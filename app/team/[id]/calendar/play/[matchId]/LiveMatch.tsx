'use client';

// ============================================================
// PARTIDA AO VIVO 2D — visão de cima (estilo jogo de botão)
// 90 minutos de jogo em 1:30 real (1x). Palestras, gritos,
// substituições, estatísticas e efeito de gol.
// ============================================================

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  createTeam, createMatchState, stepMinute, substitute, applyShout, runAiForSide,
  possessionPct, anchorFor, zoneFromTacY, dynamicOvr, positionLabel, collectPlayerStatLines,
  SHOUTS, type ShoutId, type MatchState, type MatchEvent, type SimPlayerInput,
  type SimPlayer, type Side, type BallSegment,
} from '../../../../../../lib/liveMatch/engine';
import { TALK_OPTIONS, resolveTalk, type TalkPhase, type TalkContext } from '../../../../../../lib/liveMatch/talks';
import { moraleOvrModifier } from '../../../../../../lib/morale';
import { finishMatch } from './actions';

type MatchInfo = {
  id: number;
  homeTeam: { id: number; name: string; logo: string | null };
  awayTeam: { id: number; name: string; logo: string | null };
};

type Props = {
  match: MatchInfo;
  homePlayers: SimPlayerInput[];
  awayPlayers: SimPlayerInput[];
  userSide: Side;
  teamId: number;
};

type UiPhase = 'PRETALK' | 'TALK_REACTION' | 'PLAYING' | 'HALFTALK' | 'FINALTALK' | 'SUMMARY';

const HOME_COLOR = '#38bdf8';
const AWAY_COLOR = '#f87171';

const CANVAS_W = 940;
const CANVAS_H = 560;
const PAD = 28;

const px = (x: number) => PAD + (x / 100) * (CANVAS_W - 2 * PAD);
const py = (y: number) => PAD + (y / 100) * (CANVAS_H - 2 * PAD);

const posAbbrev = (pos: string) => positionLabel(pos).short;

export default function LiveMatch({ match, homePlayers, awayPlayers, userSide, teamId }: Props) {
  const router = useRouter();

  // ---------- Estado do engine (mutável, fora do React) ----------
  const stateRef = useRef<MatchState | null>(null);
  if (!stateRef.current) {
    const home = createTeam(match.homeTeam.id, match.homeTeam.name, match.homeTeam.logo, 'home', HOME_COLOR, homePlayers);
    const away = createTeam(match.awayTeam.id, match.awayTeam.name, match.awayTeam.logo, 'away', AWAY_COLOR, awayPlayers);
    // Palestra "invisível" do técnico adversário
    const ai = userSide === 'home' ? away : home;
    ai.talkMod = [0, 1, 1, 2, -1][Math.floor(Math.random() * 5)];
    stateRef.current = createMatchState(home, away);
  }

  // ---------- Estado de UI ----------
  const [uiPhase, setUiPhase] = useState<UiPhase>('PRETALK');
  const [afterReaction, setAfterReaction] = useState<UiPhase>('PLAYING');
  const [minute, setMinute] = useState(0);
  const [scores, setScores] = useState({ home: 0, away: 0 });
  const [feed, setFeed] = useState<MatchEvent[]>([]);
  const [possession, setPossession] = useState({ home: 50, away: 50 });
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [paused, setPaused] = useState(false);
  const [goalInfo, setGoalInfo] = useState<{ side: Side; text: string } | null>(null);
  const [subsOpen, setSubsOpen] = useState(false);
  const [subOutId, setSubOutId] = useState<number | null>(null);
  const [subInId, setSubInId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [talkReaction, setTalkReaction] = useState<{ text: string; quality: string } | null>(null);
  const [rightTab, setRightTab] = useState<'feed' | 'stats'>('feed');
  const [saving, setSaving] = useState(false);
  const [, forceRender] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<{ segments: BallSegment[]; start: number; dur: number }>({ segments: [], start: 0, dur: 1000 });
  const ballRef = useRef({ x: 50, y: 50 });
  const posMapRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const goalPauseRef = useRef(false);

  const aiSide: Side = userSide === 'home' ? 'away' : 'home';
  const userTeam = () => (userSide === 'home' ? stateRef.current!.home : stateRef.current!.away);
  const oppTeam = () => (userSide === 'home' ? stateRef.current!.away : stateRef.current!.home);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  // ---------- Contexto para palestras ----------
  const talkCtx = useCallback((): TalkContext => {
    const st = stateRef.current!;
    const mine = userTeam().players.filter(p => p.onField && !p.sentOff);
    const theirs = oppTeam().players.filter(p => p.onField && !p.sentOff);
    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 60);
    const myGoals = userTeam().stats.goals;
    const oppGoals = oppTeam().stats.goals;
    return {
      avgMorale: avg(mine.map(p => p.attrs.morale)),
      avgMentality: avg(mine.map(p => p.attrs.mentality)),
      isFavorite: avg(mine.map(p => p.attrs.overall)) >= avg(theirs.map(p => p.attrs.overall)),
      scoreDiff: myGoals - oppGoals,
    };
  }, [userSide]);

  const handleTalk = (phase: TalkPhase, optionId: string) => {
    const res = resolveTalk(phase, optionId, talkCtx());
    const team = userTeam();
    team.talkMod = Math.max(-4, Math.min(5, team.talkMod + res.perfMod));
    team.moraleDelta += res.moraleDelta;
    setTalkReaction({ text: res.reaction, quality: res.quality });
    setAfterReaction(phase === 'FINAL' ? 'SUMMARY' : 'PLAYING');
    setUiPhase('TALK_REACTION');
  };

  // ---------- Tick do engine (1 minuto de jogo) ----------
  const running = uiPhase === 'PLAYING' && !paused && !subsOpen;

  useEffect(() => {
    if (!running) return;
    const dur = 1000 / speed;
    const timer = setInterval(() => {
      if (goalPauseRef.current) return;
      const st = stateRef.current!;
      runAiForSide(st, aiSide);
      const res = stepMinute(st);

      animRef.current = { segments: res.segments, start: performance.now(), dur };
      setMinute(res.minute);
      setScores({ home: st.home.stats.goals, away: st.away.stats.goals });
      setPossession(possessionPct(st));

      const feedEvents = res.events.filter(e => e.type !== 'CHANCE' && e.type !== 'KICKOFF');
      if (feedEvents.length) setFeed(f => [...feedEvents.reverse(), ...f].slice(0, 100));

      const injury = res.events.find(e => e.type === 'INJURY' && e.side === userSide);
      if (injury) showToast('🚑 Jogador lesionado! Considere uma substituição.');

      if (res.goalScored) {
        const goalEvent = res.events.find(e => e.type === 'GOAL');
        setGoalInfo({ side: res.goalScored, text: goalEvent?.text ?? 'GOL!' });
        goalPauseRef.current = true;
        setTimeout(() => {
          goalPauseRef.current = false;
          setGoalInfo(null);
        }, 3000);
      }

      if (res.phase === 'HALFTIME') setUiPhase('HALFTALK');
      else if (res.phase === 'FULLTIME') setTimeout(() => setUiPhase('FINALTALK'), 1200);
    }, dur);
    return () => clearInterval(timer);
  }, [running, speed, aiSide, userSide, showToast]);

  // ---------- Animação (canvas, visão de cima) ----------
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const st = stateRef.current!;
      const now = performance.now();

      // ----- Bola: interpola segmentos do minuto atual -----
      // Easing por tipo de lance: chute sai forte e desacelera; drible é
      // condução constante; passe/demais são suaves (smoothstep).
      const easeFor = (kind: BallSegment['kind'], t: number) =>
        kind === 'shot' || kind === 'clearance' ? 1 - Math.pow(1 - t, 2.2)
        : kind === 'dribble' || kind === 'idle' ? t
        : t * t * (3 - 2 * t);

      const anim = animRef.current;
      let arc = 0; // 0..1 — altura visual da bola alçada
      let activeSeg: BallSegment | null = null; // lance em andamento
      let segT = 0;
      if (anim.segments.length) {
        const p = Math.min(1, (now - anim.start) / anim.dur);
        let acc = 0;
        let found = false;
        for (const seg of anim.segments) {
          if (p <= acc + seg.dur) {
            const t = (p - acc) / Math.max(seg.dur, 0.0001);
            const ease = easeFor(seg.kind, t);
            ballRef.current = { x: seg.x0 + (seg.x1 - seg.x0) * ease, y: seg.y0 + (seg.y1 - seg.y0) * ease };
            if (seg.lofted) arc = Math.sin(t * Math.PI);
            activeSeg = seg;
            segT = t;
            found = true;
            break;
          }
          acc += seg.dur;
        }
        if (!found) {
          const last = anim.segments[anim.segments.length - 1];
          ballRef.current = { x: last.x1, y: last.y1 };
          activeSeg = last;
          segT = 1;
        }
      }
      const ball = ballRef.current;

      // ----- Campo -----
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      // Grama listrada
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
        ctx.fillRect((CANVAS_W / 10) * i, 0, CANVAS_W / 10, CANVAS_H);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      // Linhas externas
      ctx.strokeRect(px(0), py(0), px(100) - px(0), py(100) - py(0));
      // Meio-campo
      ctx.beginPath(); ctx.moveTo(px(50), py(0)); ctx.lineTo(px(50), py(100)); ctx.stroke();
      ctx.beginPath(); ctx.arc(px(50), py(50), 55, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(px(50), py(50), 3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
      // Áreas
      for (const sideX of [0, 100]) {
        const dir = sideX === 0 ? 1 : -1;
        ctx.strokeRect(px(sideX), py(24), (px(16) - px(0)) * dir, py(76) - py(24));
        ctx.strokeRect(px(sideX), py(37), (px(6) - px(0)) * dir, py(63) - py(37));
        // Marca do pênalti
        ctx.beginPath(); ctx.arc(px(sideX + dir * 11), py(50), 2.5, 0, Math.PI * 2); ctx.fill();
        // Gol
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(px(sideX) - (sideX === 0 ? 7 : 0), py(44), 7, py(56) - py(44));
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
      }

      // ----- Jogadores -----
      const posMap = posMapRef.current;
      for (const team of [st.home, st.away]) {
        for (const p of team.players) {
          const key = `${team.side}-${p.id}`;
          if (!p.onField || p.sentOff) { posMap.delete(key); continue; }
          const anchor = anchorFor(team.side, p.tacX ?? 50, p.tacY ?? 50);
          const isGK = zoneFromTacY(p.tacY) === 'GK';
          const attackDir = team.side === 'home' ? 1 : -1;
          const possessing = st.lastPossession === team.side;
          const shift = isGK ? 0 : (possessing ? 5 : -3) * attackDir;
          const pullX = isGK ? 0.03 : 0.15;
          const pullY = isGK ? 0.08 : 0.2;
          const wob = Math.sin(now / 700 + p.id) * 1.3;
          let tx = Math.max(1, Math.min(99, anchor.x + shift + (ball.x - anchor.x) * pullX + wob));
          let ty = Math.max(2, Math.min(98, anchor.y + (ball.y - anchor.y) * pullY + Math.cos(now / 800 + p.id) * 1.3));
          let k = 0.07;

          // Jogadores participam do lance ativo:
          if (activeSeg && activeSeg.side === team.side) {
            if (activeSeg.kind === 'dribble' && activeSeg.fromId === p.id) {
              // Conduz a bola: corre junto com ela
              tx = ball.x; ty = ball.y; k = 0.35;
            } else if (activeSeg.toId === p.id) {
              // Corre para o ponto onde vai receber
              tx = activeSeg.x1; ty = activeSeg.y1; k = 0.18;
            } else if (activeSeg.fromId === p.id && segT < 0.4) {
              // Executa o lance: fica na origem até a bola sair
              tx = activeSeg.x0; ty = activeSeg.y0; k = 0.18;
            }
          }

          let cur = posMap.get(key);
          if (!cur) { cur = { x: anchor.x, y: anchor.y }; posMap.set(key, cur); }
          cur.x += (tx - cur.x) * k;
          cur.y += (ty - cur.y) * k;

          const cx = px(cur.x);
          const cy = py(cur.y);

          // Botão (disco) do jogador
          ctx.beginPath();
          ctx.arc(cx, cy + 2, 9, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(cx, cy, 9, 0, Math.PI * 2);
          ctx.fillStyle = isGK ? '#facc15' : team.color;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = p.injured ? '#ef4444' : 'rgba(255,255,255,0.85)';
          ctx.stroke();

          // Cartão amarelo pendente
          if (p.yellow >= 1) {
            ctx.fillStyle = '#facc15';
            ctx.fillRect(cx + 5, cy - 12, 5, 7);
          }

          // Nome
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.fillText(p.name.split(' ')[0].slice(0, 10), cx, cy + 21);
        }
      }

      // ----- Bola -----
      const bx = px(ball.x);
      const by = py(ball.y);
      const r = 5 + arc * 3; // bola alçada "sobe" (cresce e sombra se afasta)
      ctx.beginPath();
      ctx.arc(bx + 1.5 + arc * 4, by + 2.5 + arc * 6, 5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,0,0,${0.35 - arc * 0.15})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, by - arc * 6, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#111';
      ctx.stroke();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---------- Substituições ----------
  const confirmSub = () => {
    if (subOutId == null || subInId == null) return;
    const res = substitute(stateRef.current!, userSide, subOutId, subInId);
    if (res.ok) {
      setFeed(f => [{ minute, type: 'SUB', side: userSide, text: `🔁 ${res.msg}` } as MatchEvent, ...f]);
      setSubOutId(null);
      setSubInId(null);
      forceRender(n => n + 1);
    }
    showToast(res.ok ? `🔁 ${res.msg}` : `⚠️ ${res.msg}`);
  };

  const handleShout = (id: ShoutId) => {
    const res = applyShout(stateRef.current!, userSide, id);
    if (res.ok) {
      setFeed(f => [{ minute, type: 'SHOUT', side: userSide, text: res.msg } as MatchEvent, ...f]);
      forceRender(n => n + 1);
    } else {
      showToast(`⏳ ${res.msg}`);
    }
  };

  // ---------- Fim de jogo ----------
  const handleFinish = async () => {
    setSaving(true);
    const st = stateRef.current!;
    await finishMatch(match.id, st.home.stats.goals, st.away.stats.goals, teamId, {
      moraleDelta: userTeam().moraleDelta,
      playerStats: collectPlayerStatLines(st.home, st.away),
    });
    router.push(`/team/${teamId}/calendar`);
  };

  // ---------- Dados derivados p/ UI ----------
  const st = stateRef.current!;
  const mine = userTeam();
  const shoutCooldown = Math.max(0, mine.shoutCooldownUntil - minute);
  const userField = mine.players.filter(p => p.onField && !p.sentOff);
  const userBench = mine.players.filter(p => !p.onField && !p.sentOff);

  const phaseLabel =
    uiPhase === 'PRETALK' ? 'VESTIÁRIO' :
    uiPhase === 'HALFTALK' ? 'INTERVALO' :
    uiPhase === 'FINALTALK' || uiPhase === 'SUMMARY' ? 'FIM DE JOGO' :
    minute <= 45 ? '1º TEMPO' : '2º TEMPO';

  const statRows: { label: string; h: number | string; a: number | string }[] = [
    { label: 'Posse de bola', h: `${possession.home}%`, a: `${possession.away}%` },
    { label: 'Finalizações', h: st.home.stats.shots, a: st.away.stats.shots },
    { label: 'No gol', h: st.home.stats.shotsOnTarget, a: st.away.stats.shotsOnTarget },
    { label: 'Passes certos', h: st.home.stats.passes, a: st.away.stats.passes },
    { label: 'Passes errados', h: st.home.stats.passesMissed, a: st.away.stats.passesMissed },
    { label: 'Cruzamentos', h: st.home.stats.crosses, a: st.away.stats.crosses },
    { label: 'Divididas ganhas', h: st.home.stats.tacklesWon, a: st.away.stats.tacklesWon },
    { label: 'Escanteios', h: st.home.stats.corners, a: st.away.stats.corners },
    { label: 'Defesas', h: st.home.stats.saves, a: st.away.stats.saves },
    { label: 'Faltas', h: st.home.stats.fouls, a: st.away.stats.fouls },
    { label: 'Cartões amarelos', h: st.home.stats.yellowCards, a: st.away.stats.yellowCards },
    { label: 'Cartões vermelhos', h: st.home.stats.redCards, a: st.away.stats.redCards },
  ];

  const talkPhaseNow: TalkPhase = uiPhase === 'PRETALK' ? 'PRE' : uiPhase === 'HALFTALK' ? 'HALF' : 'FINAL';

  const staminaColor = (s: number) => (s > 60 ? '#4ade80' : s > 35 ? '#facc15' : '#ef4444');

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto', position: 'relative' }}>
      <style>{`
        @keyframes goalPop {
          0% { transform: scale(0.2) rotate(-6deg); opacity: 0; }
          50% { transform: scale(1.15) rotate(2deg); opacity: 1; }
          100% { transform: scale(1) rotate(0); opacity: 1; }
        }
        @keyframes goalFlash {
          0%, 100% { background: rgba(0,0,0,0.75); }
          50% { background: rgba(74, 222, 128, 0.25); }
        }
        @keyframes slideUp { from { transform: translateY(16px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .shout-btn { padding: 8px 12px; border-radius: 10px; border: 1px solid var(--color-border); background: rgba(255,255,255,0.06); color: #fff; cursor: pointer; font-size: 0.82rem; transition: all 0.15s; }
        .shout-btn:hover:not(:disabled) { background: rgba(255,255,255,0.15); transform: translateY(-1px); }
        .shout-btn:disabled { opacity: 0.35; cursor: not-allowed; }
        .talk-option { display: block; width: 100%; text-align: left; padding: 14px 16px; margin-bottom: 10px; border-radius: 12px; border: 1px solid var(--color-border); background: rgba(255,255,255,0.05); color: #fff; cursor: pointer; transition: all 0.15s; }
        .talk-option:hover { background: rgba(255,255,255,0.12); transform: translateX(4px); }
        .sub-row { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; cursor: pointer; border: 1px solid transparent; }
        .sub-row:hover { background: rgba(255,255,255,0.08); }
        .sub-row.selected { border-color: var(--color-primary); background: rgba(255,255,255,0.1); }
      `}</style>

      {/* ===== Placar ===== */}
      <div className="glass-panel" style={{ padding: '14px 24px', marginBottom: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
          {match.homeTeam.logo && <Image src={match.homeTeam.logo} width={42} height={42} alt="home" />}
          <div>
            <div style={{ fontWeight: 'bold', fontSize: '1.05rem' }}>{match.homeTeam.name}</div>
            <div style={{ fontSize: '0.75rem', color: HOME_COLOR }}>● Mandante {userSide === 'home' ? '(você)' : ''}</div>
          </div>
        </div>

        <div style={{ textAlign: 'center', padding: '0 24px' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--color-primary)', fontWeight: 'bold', letterSpacing: '2px' }}>{phaseLabel}</div>
          <div style={{ fontSize: '2.6rem', fontWeight: 'bold', lineHeight: 1.1 }}>
            {scores.home} <span style={{ color: 'var(--color-text-muted)', fontSize: '1.6rem' }}>x</span> {scores.away}
          </div>
          <div style={{ fontSize: '1rem', color: 'var(--color-primary)', fontWeight: 'bold' }}>{minute}'</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, justifyContent: 'flex-end' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 'bold', fontSize: '1.05rem' }}>{match.awayTeam.name}</div>
            <div style={{ fontSize: '0.75rem', color: AWAY_COLOR }}>Visitante {userSide === 'away' ? '(você)' : ''} ●</div>
          </div>
          {match.awayTeam.logo && <Image src={match.awayTeam.logo} width={42} height={42} alt="away" />}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
        {/* ===== Campo ===== */}
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          <div className="glass-panel" style={{ padding: '10px', position: 'relative' }}>
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              style={{ width: '100%', height: 'auto', borderRadius: '10px', display: 'block' }}
            />

            {/* Efeito de GOL */}
            {goalInfo && (
              <div style={{
                position: 'absolute', inset: '10px', borderRadius: '10px', display: 'flex',
                flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                animation: 'goalFlash 0.6s ease-in-out 3', background: 'rgba(0,0,0,0.75)', zIndex: 10,
              }}>
                <div style={{
                  fontSize: '4.5rem', fontWeight: 900, color: '#4ade80',
                  textShadow: '0 0 30px rgba(74,222,128,0.8)', animation: 'goalPop 0.5s ease-out',
                  letterSpacing: '4px',
                }}>
                  GOOOOOL!
                </div>
                <div style={{ fontSize: '1.1rem', marginTop: '10px', color: '#fff', animation: 'slideUp 0.5s ease-out 0.2s both', textAlign: 'center', padding: '0 30px' }}>
                  {goalInfo.text}
                </div>
              </div>
            )}
          </div>

          {/* ===== Controles ===== */}
          <div className="glass-panel" style={{ padding: '12px 16px', marginTop: '12px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button className="shout-btn" onClick={() => setPaused(p => !p)} disabled={uiPhase !== 'PLAYING'} style={{ fontWeight: 'bold' }}>
              {paused ? '▶️ Continuar' : '⏸️ Pausar'}
            </button>
            {[1, 2, 4].map(s => (
              <button
                key={s}
                className="shout-btn"
                onClick={() => setSpeed(s as 1 | 2 | 4)}
                style={{ fontWeight: speed === s ? 'bold' : 'normal', borderColor: speed === s ? 'var(--color-primary)' : undefined }}
              >
                {s}x
              </button>
            ))}
            <button className="shout-btn" onClick={() => setSubsOpen(true)} disabled={uiPhase !== 'PLAYING'} style={{ fontWeight: 'bold' }}>
              🔁 Substituições ({mine.subsLeft})
            </button>

            <div style={{ width: '1px', height: '24px', background: 'var(--color-border)' }} />

            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
              GRITOS {shoutCooldown > 0 ? `(aguarde ${shoutCooldown}')` : ''}
            </span>
            {(Object.keys(SHOUTS) as ShoutId[]).map(id => (
              <button
                key={id}
                className="shout-btn"
                title={SHOUTS[id].desc}
                disabled={uiPhase !== 'PLAYING' || shoutCooldown > 0}
                onClick={() => handleShout(id)}
              >
                {SHOUTS[id].emoji} {SHOUTS[id].label}
              </button>
            ))}
          </div>
        </div>

        {/* ===== Painel lateral: Lances / Estatísticas ===== */}
        <div className="glass-panel" style={{ width: '340px', flexShrink: 0, padding: '16px', maxHeight: '720px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <button className="shout-btn" style={{ flex: 1, fontWeight: rightTab === 'feed' ? 'bold' : 'normal', borderColor: rightTab === 'feed' ? 'var(--color-primary)' : undefined }} onClick={() => setRightTab('feed')}>
              📣 Lances
            </button>
            <button className="shout-btn" style={{ flex: 1, fontWeight: rightTab === 'stats' ? 'bold' : 'normal', borderColor: rightTab === 'stats' ? 'var(--color-primary)' : undefined }} onClick={() => setRightTab('stats')}>
              📊 Estatísticas
            </button>
          </div>

          {rightTab === 'feed' ? (
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {feed.length === 0 && <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>A bola vai rolar...</div>}
              {feed.map((e, i) => (
                <div key={i} style={{
                  display: 'flex', gap: '8px', fontSize: '0.82rem', padding: '6px 8px', borderRadius: '8px',
                  background: e.isKey ? 'rgba(74, 222, 128, 0.12)' : 'rgba(0,0,0,0.2)',
                  border: e.isKey ? '1px solid rgba(74, 222, 128, 0.35)' : '1px solid transparent',
                  animation: i === 0 ? 'slideUp 0.25s ease-out' : undefined,
                }}>
                  <span style={{ fontWeight: 'bold', color: 'var(--color-primary)', minWidth: '30px' }}>{e.minute}'</span>
                  <span>{e.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ overflowY: 'auto' }}>
              {/* Barra de posse */}
              <div style={{ marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                  <span style={{ color: HOME_COLOR, fontWeight: 'bold' }}>{possession.home}%</span>
                  <span style={{ color: 'var(--color-text-muted)' }}>Posse</span>
                  <span style={{ color: AWAY_COLOR, fontWeight: 'bold' }}>{possession.away}%</span>
                </div>
                <div style={{ display: 'flex', height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${possession.home}%`, background: HOME_COLOR }} />
                  <div style={{ width: `${possession.away}%`, background: AWAY_COLOR }} />
                </div>
              </div>
              {statRows.map((row, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 4px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.85rem' }}>
                  <span style={{ width: '46px', fontWeight: 'bold', color: HOME_COLOR }}>{row.h}</span>
                  <span style={{ color: 'var(--color-text-muted)' }}>{row.label}</span>
                  <span style={{ width: '46px', textAlign: 'right', fontWeight: 'bold', color: AWAY_COLOR }}>{row.a}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ===== Toast ===== */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: '30px', left: '50%', transform: 'translateX(-50%)',
          background: 'rgba(15, 23, 42, 0.95)', border: '1px solid var(--color-border)',
          padding: '12px 24px', borderRadius: '12px', zIndex: 100, animation: 'slideUp 0.25s ease-out',
          fontSize: '0.9rem', boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
        }}>
          {toast}
        </div>
      )}

      {/* ===== Modal: Palestra (pré / intervalo / final) ===== */}
      {(uiPhase === 'PRETALK' || uiPhase === 'HALFTALK' || uiPhase === 'FINALTALK') && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="glass-panel" style={{ padding: '32px', maxWidth: '560px', width: '92%', animation: 'slideUp 0.3s ease-out' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--color-primary)', fontWeight: 'bold', letterSpacing: '2px', marginBottom: '6px' }}>
              {uiPhase === 'PRETALK' ? '🚪 VESTIÁRIO — ANTES DO JOGO' : uiPhase === 'HALFTALK' ? '🚪 VESTIÁRIO — INTERVALO' : '🚪 VESTIÁRIO — APÓS O APITO FINAL'}
            </div>
            <h2 style={{ marginBottom: '6px' }}>
              {uiPhase === 'PRETALK' ? 'Palestra inicial' : uiPhase === 'HALFTALK' ? `Intervalo: ${scores.home} x ${scores.away}` : `Fim de jogo: ${scores.home} x ${scores.away}`}
            </h2>
            <p style={{ color: 'var(--color-text-muted)', marginBottom: '20px', fontSize: '0.9rem' }}>
              Os jogadores olham para você, Mister. O que vai dizer? A escolha certa depende do momento — e o vestiário vai reagir.
            </p>
            {TALK_OPTIONS[talkPhaseNow].map(opt => (
              <button key={opt.id} className="talk-option" onClick={() => handleTalk(talkPhaseNow, opt.id)}>
                <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>{opt.emoji} {opt.label}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>{opt.speech}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ===== Modal: Reação do vestiário ===== */}
      {uiPhase === 'TALK_REACTION' && talkReaction && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="glass-panel" style={{ padding: '32px', maxWidth: '480px', width: '92%', textAlign: 'center', animation: 'slideUp 0.3s ease-out' }}>
            <div style={{ fontSize: '3rem', marginBottom: '12px' }}>
              {talkReaction.quality === 'great' ? '🔥' : talkReaction.quality === 'ok' ? '👍' : '😬'}
            </div>
            <p style={{ fontSize: '1.05rem', marginBottom: '24px' }}>{talkReaction.text}</p>
            <button className="btn-primary" style={{ padding: '12px 32px' }} onClick={() => { setTalkReaction(null); setUiPhase(afterReaction); }}>
              {afterReaction === 'SUMMARY' ? 'Ver resumo da partida' : uiPhase === 'TALK_REACTION' && minute >= 45 ? 'Voltar para o 2º tempo' : 'Ir para o jogo!'}
            </button>
          </div>
        </div>
      )}

      {/* ===== Modal: Substituições ===== */}
      {subsOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="glass-panel" style={{ padding: '24px', maxWidth: '820px', width: '94%', maxHeight: '86vh', display: 'flex', flexDirection: 'column', animation: 'slideUp 0.3s ease-out' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0 }}>🔁 Substituições — restam {mine.subsLeft}</h3>
              <button className="shout-btn" onClick={() => { setSubsOpen(false); setSubOutId(null); setSubInId(null); }}>✖ Fechar</button>
            </div>

            <div style={{ display: 'flex', gap: '16px', overflow: 'hidden', flex: 1 }}>
              {/* Em campo */}
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <h4 style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>EM CAMPO (sai)</h4>
                {userField.map(p => (
                  <div key={p.id} className={`sub-row ${subOutId === p.id ? 'selected' : ''}`} onClick={() => setSubOutId(p.id)}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 'bold', color: 'var(--color-text-muted)', width: '30px' }}>{posAbbrev(p.position)}</span>
                    <span style={{ flex: 1, fontSize: '0.88rem' }}>
                      {p.name.split(' ').slice(0, 2).join(' ')}
                      {p.injured && ' 🚑'}
                      {p.yellow >= 1 && ' 🟨'}
                    </span>
                    <span style={{ fontWeight: 'bold', fontSize: '0.85rem', color: '#4ade80', width: '28px' }}>{p.effOvr}</span>
                    <div style={{ width: '60px', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px' }}>
                      <div style={{ width: `${p.stamina}%`, height: '100%', background: staminaColor(p.stamina), borderRadius: '3px' }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Banco */}
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <h4 style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>BANCO (entra)</h4>
                {userBench.length === 0 && <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Banco vazio.</div>}
                {userBench.map(p => (
                  <div key={p.id} className={`sub-row ${subInId === p.id ? 'selected' : ''}`} onClick={() => setSubInId(p.id)}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 'bold', color: 'var(--color-text-muted)', width: '30px' }}>{posAbbrev(p.position)}</span>
                    <span style={{ flex: 1, fontSize: '0.88rem' }}>{p.name.split(' ').slice(0, 2).join(' ')}</span>
                    <span style={{ fontWeight: 'bold', fontSize: '0.85rem', color: '#facc15', width: '28px' }}>{p.attrs.overall}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Aviso de posição + confirmar */}
            <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              {subOutId != null && subInId != null && (() => {
                const out = mine.players.find(p => p.id === subOutId)!;
                const inn = mine.players.find(p => p.id === subInId)!;
                const newOvr = dynamicOvr(inn.attrs.overall, inn.position, out.tacX, out.tacY) + moraleOvrModifier(inn.attrs.morale);
                const penalty = newOvr < inn.attrs.overall + moraleOvrModifier(inn.attrs.morale);
                return (
                  <span style={{ fontSize: '0.82rem', color: penalty ? '#fb923c' : 'var(--color-text-muted)' }}>
                    {inn.name.split(' ')[0]} jogará na posição de {out.name.split(' ')[0]} com OVR <strong style={{ color: penalty ? '#fb923c' : '#4ade80' }}>{newOvr}</strong>
                    {penalty && ' (fora de posição!)'}
                  </span>
                );
              })()}
              <button
                className="btn-primary"
                style={{ marginLeft: 'auto', padding: '10px 28px', opacity: subOutId != null && subInId != null ? 1 : 0.4 }}
                disabled={subOutId == null || subInId == null || mine.subsLeft <= 0}
                onClick={confirmSub}
              >
                Confirmar substituição
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Resumo final ===== */}
      {uiPhase === 'SUMMARY' && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, overflowY: 'auto' }}>
          <div className="glass-panel" style={{ padding: '32px', maxWidth: '640px', width: '94%', maxHeight: '90vh', overflowY: 'auto', animation: 'slideUp 0.3s ease-out' }}>
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--color-primary)', fontWeight: 'bold', letterSpacing: '2px' }}>FIM DE JOGO</div>
              <div style={{ fontSize: '2.8rem', fontWeight: 'bold' }}>
                {match.homeTeam.name.split(' ')[0]} {scores.home} x {scores.away} {match.awayTeam.name.split(' ')[0]}
              </div>
            </div>

            {statRows.map((row, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 4px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.9rem' }}>
                <span style={{ width: '50px', fontWeight: 'bold', color: HOME_COLOR }}>{row.h}</span>
                <span style={{ color: 'var(--color-text-muted)' }}>{row.label}</span>
                <span style={{ width: '50px', textAlign: 'right', fontWeight: 'bold', color: AWAY_COLOR }}>{row.a}</span>
              </div>
            ))}

            {/* Destaques */}
            {(() => {
              const all = [...st.home.players, ...st.away.players];
              const scorers = all.filter(p => p.stats.goals > 0).sort((a, b) => b.stats.goals - a.stats.goals);
              if (!scorers.length) return null;
              return (
                <div style={{ marginTop: '16px' }}>
                  <h4 style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>⚽ GOLS</h4>
                  {scorers.map(p => (
                    <div key={p.id} style={{ fontSize: '0.88rem', padding: '3px 0' }}>
                      {p.name} — {p.stats.goals} gol{p.stats.goals > 1 ? 's' : ''}
                    </div>
                  ))}
                </div>
              );
            })()}

            <div style={{ textAlign: 'center', marginTop: '24px' }}>
              <button className="btn-primary" style={{ padding: '14px 40px', fontSize: '1.05rem', opacity: saving ? 0.6 : 1 }} disabled={saving} onClick={handleFinish}>
                {saving ? 'Salvando...' : 'Confirmar e voltar ao calendário'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
