'use client';

import { useState, Suspense } from 'react';
import Image from 'next/image';
import { submitManager } from './actions';
import { useSearchParams } from 'next/navigation';

function CreateManagerForm() {
  const searchParams = useSearchParams();
  const teamId = searchParams.get('teamId') || '1';
  const [avatar, setAvatar] = useState('/avatars/m1.png');

  const avatars = [
    '/avatars/m1.png',
    '/avatars/m2.png',
    '/avatars/f1.png',
    '/avatars/f2.png'
  ];

  return (
    <div className="app-layout animate-fade-in" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'radial-gradient(circle at center, #1e293b 0%, #020617 100%)' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '900px', padding: '40px', display: 'flex', gap: '40px', flexWrap: 'wrap' }}>
        
        {/* Lado Esquerdo - Foto */}
        <div style={{ flex: '1 1 300px', textAlign: 'center' }}>
          <h2 style={{ marginBottom: '8px', fontSize: '1.8rem', color: '#fff' }}>Criar Treinador</h2>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: '32px' }}>A diretoria aguarda a sua assinatura.</p>
          
          <div style={{ position: 'relative', width: '200px', height: '200px', margin: '0 auto 24px auto', borderRadius: '50%', overflow: 'hidden', border: '4px solid var(--color-primary)', boxShadow: '0 0 30px rgba(0,255,136,0.3)' }}>
             <Image src={avatar} alt="Avatar do Treinador" fill style={{ objectFit: 'cover' }} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', flexWrap: 'wrap' }}>
            {avatars.map(src => (
              <div 
                key={src} 
                onClick={() => setAvatar(src)}
                style={{ 
                  width: '60px', height: '60px', borderRadius: '50%', overflow: 'hidden', cursor: 'pointer', 
                  border: avatar === src ? '3px solid #4ade80' : '2px solid rgba(255,255,255,0.1)',
                  opacity: avatar === src ? 1 : 0.5,
                  transition: 'all 0.2s',
                  transform: avatar === src ? 'scale(1.1)' : 'scale(1)'
                }}
              >
                <Image src={src} alt="Avatar option" width={60} height={60} style={{ objectFit: 'cover' }} />
              </div>
            ))}
          </div>
        </div>

        {/* Lado Direito - Formulário */}
        <form action={submitManager} style={{ flex: '2 1 400px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="avatarUrl" value={avatar} />

          <div style={{ display: 'flex', gap: '16px' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Nome</label>
              <input type="text" name="firstName" required className="glass-card" style={{ width: '100%', padding: '12px', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' }} placeholder="Ex: Pep" />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Sobrenome</label>
              <input type="text" name="lastName" required className="glass-card" style={{ width: '100%', padding: '12px', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' }} placeholder="Ex: Guardiola" />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Apelido (Como deseja ser chamado)</label>
            <input type="text" name="nickname" required className="glass-card" style={{ width: '100%', padding: '12px', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' }} placeholder="Ex: Mister" />
          </div>

          <div style={{ display: 'flex', gap: '16px' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Sexo</label>
              <select name="gender" required className="glass-card" style={{ width: '100%', padding: '12px', color: '#fff', border: '1px solid rgba(255,255,255,0.1)', background: '#020617' }}>
                <option value="Male">Masculino</option>
                <option value="Female">Feminino</option>
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Nacionalidade</label>
              <input type="text" name="nationality" required className="glass-card" style={{ width: '100%', padding: '12px', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' }} placeholder="Ex: Brasileiro" />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Data de Nascimento</label>
            <input type="date" name="birthDate" required className="glass-card" style={{ width: '100%', padding: '12px', color: '#fff', border: '1px solid rgba(255,255,255,0.1)', background: '#020617' }} />
          </div>

          <button type="submit" className="btn-primary" style={{ marginTop: 'auto', padding: '16px', fontSize: '1.2rem', boxShadow: '0 0 20px rgba(0, 255, 136, 0.4)' }}>
            Assinar Contrato
          </button>
        </form>
      </div>
    </div>
  );
}

export default function CreateManagerPage() {
  return (
    <Suspense fallback={<div style={{ color: '#fff', padding: '40px' }}>Preparando o escritório...</div>}>
      <CreateManagerForm />
    </Suspense>
  );
}
