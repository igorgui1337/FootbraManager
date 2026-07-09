"use client";

import Link from 'next/link';
import { useState, useEffect } from 'react';

export default function Settings() {
  const [currency, setCurrency] = useState('Euro');
  const [language, setLanguage] = useState('Português');
  const [screenSize, setScreenSize] = useState('Responsivo');
  
  const [isSaved, setIsSaved] = useState(false);

  // Carrega configurações do localStorage ao montar
  useEffect(() => {
    const savedCurrency = localStorage.getItem('footbra_currency');
    const savedLanguage = localStorage.getItem('footbra_language');
    const savedScreen = localStorage.getItem('footbra_screen');

    if (savedCurrency) setCurrency(savedCurrency);
    if (savedLanguage) setLanguage(savedLanguage);
    if (savedScreen) setScreenSize(savedScreen);
  }, []);

  const handleSave = () => {
    localStorage.setItem('footbra_currency', currency);
    localStorage.setItem('footbra_language', language);
    localStorage.setItem('footbra_screen', screenSize);
    
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  return (
    <div className="app-layout animate-fade-in">
      <main className="main-content" style={{ maxWidth: '800px', margin: '0 auto' }}>
        <header style={{ marginBottom: '32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <Link href="/">
            <button className="btn-primary" style={{ background: 'var(--color-bg-card)', color: '#fff', boxShadow: 'none' }}>
              ← Voltar
            </button>
          </Link>
          <div>
            <h2 style={{ fontSize: '1.8rem', marginBottom: '4px' }}>Configurações do Jogo</h2>
            <p style={{ color: 'var(--color-text-muted)' }}>
              Ajuste as preferências globais da sua simulação.
            </p>
          </div>
        </header>

        <div className="glass-panel" style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Idioma */}
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>Idioma</label>
            <select 
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', background: 'var(--color-bg-deep)', color: '#fff', border: '1px solid var(--color-border)', outline: 'none', fontSize: '1rem' }}
            >
              <option value="Português">Português (BR)</option>
              <option value="English">English (US)</option>
              <option value="Español">Español (ES)</option>
            </select>
          </div>

          {/* Moeda */}
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>Moeda Global</label>
            <select 
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', background: 'var(--color-bg-deep)', color: '#fff', border: '1px solid var(--color-border)', outline: 'none', fontSize: '1rem' }}
            >
              <option value="Real">Real (R$)</option>
              <option value="Euro">Euro (€)</option>
              <option value="Dollar">Dollar ($)</option>
            </select>
            <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: '6px' }}>
              Isso afetará como os valores dos jogadores e salários serão exibidos no jogo.
            </p>
          </div>

          {/* Tamanho da Tela */}
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>Tamanho da Tela</label>
            <select 
              value={screenSize}
              onChange={(e) => setScreenSize(e.target.value)}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', background: 'var(--color-bg-deep)', color: '#fff', border: '1px solid var(--color-border)', outline: 'none', fontSize: '1rem' }}
            >
              <option value="Responsivo">Responsivo (Janela)</option>
              <option value="Tela Cheia">Tela Cheia (Fullscreen)</option>
            </select>
          </div>

          <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button className="btn-primary" onClick={handleSave} style={{ padding: '12px 32px' }}>
              Salvar Alterações
            </button>
            {isSaved && <span style={{ color: 'var(--color-primary)', fontWeight: 'bold' }}>Salvo com sucesso! ✓</span>}
          </div>

        </div>
      </main>
    </div>
  );
}
