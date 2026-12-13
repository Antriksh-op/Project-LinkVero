import React, { useState } from 'react';
import { X, Mail, Lock, User } from 'lucide-react';
import type { AuthSession } from '@linkvero/shared';
import { Button, Input } from '../design-system/components';

interface AccountModalProps {
  required?: boolean;
  onClose: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  required = false,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session =
        mode === 'signup'
          ? await window.linkvero.signupEmail(email, password, displayName)
          : await window.linkvero.loginEmail(email, password);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    setError(null);
    setLoading(true);
    try {
      const session = await window.linkvero.loginOAuth(provider);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OAuth sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(6, 9, 19, 0.74)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 20,
      }}
    >
      <div
        className="lv-page-enter"
        style={{
          width: '100%',
          maxWidth: 420,
          background: 'rgba(15, 23, 42, 0.92)',
          backdropFilter: 'blur(28px) saturate(180%)',
          WebkitBackdropFilter: 'blur(28px) saturate(180%)',
          border: '1px solid var(--lv-border-strong)',
          borderRadius: 'var(--lv-radius-lg)',
          boxShadow: 'var(--lv-shadow-md), var(--lv-specular)',
          padding: 24,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img
              src="./linkvero-logo.jpg"
              alt="LinkVero"
              style={{ width: 36, height: 36, borderRadius: 10, objectFit: 'cover' }}
            />
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                {mode === 'login' ? 'Sign In to LinkVero' : 'Create LinkVero Account'}
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--lv-text-muted)' }}>
                {required
                  ? 'Sign in once to link your devices and access LinkVero.'
                  : 'Sync your Device Book and profile across all your computers.'}
              </p>
            </div>
          </div>
          {!required && (
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X size={16} />
            </Button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <Button
            variant="secondary"
            style={{ flex: 1 }}
            disabled={loading}
            onClick={() => void handleOAuth('google')}
          >
            Continue with Google
          </Button>
          <Button
            variant="secondary"
            style={{ flex: 1 }}
            disabled={loading}
            onClick={() => void handleOAuth('github')}
          >
            Continue with GitHub
          </Button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            margin: '14px 0',
            color: 'var(--lv-text-muted)',
            fontSize: 11,
          }}
        >
          <div style={{ flex: 1, height: 1, background: 'var(--lv-border)' }} />
          <span>OR WITH EMAIL</span>
          <div style={{ flex: 1, height: 1, background: 'var(--lv-border)' }} />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {mode === 'signup' && (
            <div style={{ position: 'relative' }}>
              <Input
                placeholder="Display Name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
          )}
          <Input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            type="password"
            placeholder="Password (min 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--lv-radius-sm)',
                background: 'var(--lv-danger-soft)',
                color: 'var(--lv-danger)',
                fontSize: 12,
              }}
            >
              {error}
            </div>
          )}

          <Button type="submit" disabled={loading} style={{ marginTop: 4 }}>
            {mode === 'login' ? <Lock size={14} /> : <User size={14} />}
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </Button>
        </form>

        <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12, color: 'var(--lv-text-muted)' }}>
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login');
              setError(null);
            }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--lv-accent)',
              fontWeight: 600,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {mode === 'login' ? 'Sign Up' : 'Sign In'}
          </button>
        </div>
      </div>
    </div>
  );
};
