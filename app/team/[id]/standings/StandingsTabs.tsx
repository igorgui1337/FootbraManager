'use client';

import { useState } from 'react';
import Image from 'next/image';

export type StandingRow = {
  id: number; name: string; logo: string | null;
  p: number; j: number; v: number; e: number; d: number; gp: number; gc: number; sg: number;
};

export type StatRow = {
  playerId: number; name: string; photo: string | null;
  clubId: number | null; clubName: string; clubLogo: string | null;
  goals: number; assists: number; apps: number;
};

type Tab = 'tabela' | 'artilharia' | 'assistencias';

export default function StandingsTabs({
  standings, scorers, assisters, userTeamId, leagueName, season, seasonYear,
}: {
  standings: StandingRow[];
  scorers: StatRow[];
  assisters: StatRow[];
  userTeamId: number;
  leagueName: string;
  season: number;
  seasonYear: number;
}) {
  const [tab, setTab] = useState<Tab>('tabela');

  const subtitle =
    tab === 'tabela'
      ? `${standings.length} clubes. Posições definidas por Pontos, Saldo de Gols e Gols Pró.`
      : tab === 'artilharia'
        ? 'Maiores goleadores do campeonato nesta temporada.'
        : 'Quem mais deu passes para gol nesta temporada.';

  return (
    <main className="main-content" style={{ animation: 'fadeIn 0.4s ease-out' }}>
      <header style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '8px' }}>Classificação</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>
          {leagueName} · Temporada {season} ({seasonYear}) — {subtitle}
        </p>
      </header>

      {/* Abas */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
        <TabButton active={tab === 'tabela'} onClick={() => setTab('tabela')}>🏆 Tabela</TabButton>
        <TabButton active={tab === 'artilharia'} onClick={() => setTab('artilharia')}>🥅 Artilharia</TabButton>
        <TabButton active={tab === 'assistencias'} onClick={() => setTab('assistencias')}>🎯 Assistências</TabButton>
      </div>

      {tab === 'tabela' && <StandingsTable standings={standings} userTeamId={userTeamId} />}
      {tab === 'artilharia' && (
        <StatTable rows={scorers} userTeamId={userTeamId} valueLabel="Gols" valueOf={r => r.goals} />
      )}
      {tab === 'assistencias' && (
        <StatTable rows={assisters} userTeamId={userTeamId} valueLabel="Assist." valueOf={r => r.assists} />
      )}
    </main>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="btn-primary"
      style={{
        background: active ? 'var(--color-primary)' : 'var(--color-bg-card)',
        color: '#fff',
        boxShadow: 'none',
        border: active ? '1px solid var(--color-primary)' : '1px solid rgba(255,255,255,0.08)',
        fontWeight: active ? 'bold' : 'normal',
      }}
    >
      {children}
    </button>
  );
}

function StandingsTable({ standings, userTeamId }: { standings: StandingRow[]; userTeamId: number }) {
  return (
    <>
      <div className="glass-panel" style={{ padding: '0', overflowX: 'auto' }}>
        <table className="standings-table">
          <thead>
            <tr style={{ background: 'rgba(0,0,0,0.4)' }}>
              <th style={{ width: '40px' }}>#</th>
              <th style={{ textAlign: 'left' }}>Clube</th>
              <th style={{ color: '#fff', fontSize: '0.9rem' }}>P</th>
              <th>J</th>
              <th>V</th>
              <th>E</th>
              <th>D</th>
              <th>GP</th>
              <th>GC</th>
              <th>SG</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((team, index) => {
              const pos = index + 1;
              let zoneClass = '';
              if (pos <= 4) zoneClass = 'zone-champions';
              else if (pos > standings.length - 3) zoneClass = 'zone-relegation';

              const isUserTeam = team.id === userTeamId;

              return (
                <tr key={team.id} className={`standings-row ${zoneClass}`} style={{ background: isUserTeam ? 'rgba(255,255,255,0.05)' : 'transparent' }}>
                  <td style={{ fontWeight: 'bold' }}>{pos}</td>
                  <td className="team-name">
                    {team.logo && <Image src={team.logo} alt={team.name} width={24} height={24} />}
                    <span style={{ color: isUserTeam ? '#fff' : 'inherit' }}>{team.name}</span>
                  </td>
                  <td style={{ fontWeight: 'bold', color: '#fff', fontSize: '1.1rem' }}>{team.p}</td>
                  <td>{team.j}</td>
                  <td>{team.v}</td>
                  <td>{team.e}</td>
                  <td>{team.d}</td>
                  <td>{team.gp}</td>
                  <td>{team.gc}</td>
                  <td style={{ fontWeight: team.sg > 0 ? 'bold' : 'normal', color: team.sg > 0 ? '#4ade80' : team.sg < 0 ? '#f87171' : 'inherit' }}>
                    {team.sg > 0 ? `+${team.sg}` : team.sg}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', gap: '24px', marginTop: '16px', fontSize: '0.85rem', color: 'var(--color-text-muted)', padding: '0 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '12px', height: '12px', background: '#4ade80', borderRadius: '2px' }}></div>
          Classificação para Champions League
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '12px', height: '12px', background: '#f87171', borderRadius: '2px' }}></div>
          Rebaixamento
        </div>
      </div>
    </>
  );
}

function StatTable({
  rows, userTeamId, valueLabel, valueOf,
}: {
  rows: StatRow[];
  userTeamId: number;
  valueLabel: string;
  valueOf: (r: StatRow) => number;
}) {
  if (rows.length === 0) {
    return (
      <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
        Ainda não há dados nesta temporada. Jogue (ou avance) algumas rodadas para popular a lista.
      </div>
    );
  }

  return (
    <div className="glass-panel" style={{ padding: '0', overflowX: 'auto' }}>
      <table className="standings-table">
        <thead>
          <tr style={{ background: 'rgba(0,0,0,0.4)' }}>
            <th style={{ width: '40px' }}>#</th>
            <th style={{ textAlign: 'left' }}>Jogador</th>
            <th style={{ textAlign: 'left' }}>Clube</th>
            <th style={{ color: '#fff', fontSize: '0.9rem' }}>{valueLabel}</th>
            <th>J</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, index) => {
            const isUserPlayer = r.clubId === userTeamId;
            return (
            <tr key={r.playerId} className="standings-row" style={{ background: isUserPlayer ? 'rgba(255,255,255,0.05)' : 'transparent' }}>
              <td style={{ fontWeight: 'bold' }}>{index + 1}</td>
              <td className="team-name">
                {r.photo && <Image src={r.photo} alt={r.name} width={28} height={28} style={{ borderRadius: '50%', objectFit: 'cover' }} />}
                <span>{r.name}</span>
              </td>
              <td className="team-name">
                {r.clubLogo && <Image src={r.clubLogo} alt={r.clubName} width={22} height={22} />}
                <span style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>{r.clubName}</span>
              </td>
              <td style={{ fontWeight: 'bold', color: '#fff', fontSize: '1.1rem' }}>{valueOf(r)}</td>
              <td>{r.apps}</td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
