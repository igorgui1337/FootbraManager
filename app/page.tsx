import Link from 'next/link';
import Image from 'next/image';

export default function Home() {
  return (
    <div className="app-layout animate-fade-in" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
      
      <div className="glass-panel" style={{ padding: '60px', width: '100%', maxWidth: '500px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '40px' }}>
        
        <div>
          <Image 
            src="/logo.png" 
            alt="Footbra Manager Logo" 
            width={300} 
            height={300} 
            style={{ margin: '0 auto', display: 'block', objectFit: 'contain' }} 
            priority
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Link href="/new-game" style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', padding: '16px', fontSize: '1.2rem' }}>
              Novo Jogo
            </button>
          </Link>
          
          <Link href="/load-game" style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', padding: '16px', fontSize: '1.2rem', background: 'var(--color-bg-card)', color: '#fff', border: '1px solid var(--color-border)', boxShadow: 'none' }}>
              Carregar Jogo
            </button>
          </Link>

          <Link href="/settings" style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ width: '100%', padding: '16px', fontSize: '1.2rem', background: 'var(--color-bg-card)', color: '#fff', border: '1px solid var(--color-border)', boxShadow: 'none' }}>
              Configurar Jogo
            </button>
          </Link>
        </div>

        <div style={{ marginTop: '20px' }}>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>v1.0.0 Alpha</p>
        </div>

      </div>
    </div>
  );
}
