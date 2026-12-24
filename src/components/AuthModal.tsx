import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, LogIn, User, UserPlus, X } from 'lucide-react';
import {
  registerWithUsername,
  signInWithGoogle,
  signInWithUsername,
  validateUsernameAndPassword,
} from '../lib/firebase';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Esse nome de usuário já está em uso. Tente outro ou entre na aba Entrar.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Nome de usuário ou senha incorretos.';
    case 'auth/weak-password':
      return 'A senha precisa ter pelo menos 6 caracteres.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.';
    case 'auth/operation-not-allowed':
      return 'O cadastro com nome e senha precisa ser ativado no Firebase Console (Authentication → Sign-in method → Email/Password → Ativar). Enquanto isso, você pode usar Continuar com Google.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    default:
      return 'Não foi possível conectar agora. Tente novamente.';
  }
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    const validationError = validateUsernameAndPassword(username, password);
    if (validationError) {
      setError(validationError);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        await registerWithUsername(username, password);
        onSuccess('Conta criada! Progresso salvo na nuvem.');
      } else {
        await signInWithUsername(username, password);
        onSuccess('Bem-vindo de volta!');
      }
      setPassword('');
      onClose();
    } catch (err) {
      const msg = mapAuthError(err);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      onSuccess('Conectado com Google!');
      onClose();
    } catch (err) {
      const msg = mapAuthError(err);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="animate-modal-pop flex max-h-[90vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/92 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            {mode === 'register' ? (
              <UserPlus className="h-5 w-5 text-amber-400" />
            ) : (
              <LogIn className="h-5 w-5 text-sky-400" />
            )}
            <h2 className="font-display text-xl font-black italic text-white">
              {mode === 'register' ? 'Criar conta' : 'Entrar na conta'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar login"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-200 transition-colors hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {/* Segmented mode switcher */}
          <div className="flex gap-1 rounded-xl bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Criar conta
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Já tenho conta
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="sd-username" className="block text-xs font-bold text-slate-300">
                Nome de usuário
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="sd-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ex: davi_pro"
                  maxLength={24}
                  className="w-full rounded-xl border border-white/15 bg-slate-900/90 py-2.5 pl-9 pr-3 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Não precisa de e-mail · 3 a 24 caracteres (letras, números, _ . -)
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sd-password" className="block text-xs font-bold text-slate-300">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="sd-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  maxLength={64}
                  className="w-full rounded-xl border border-white/15 bg-slate-900/90 py-2.5 pl-9 pr-10 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2.5 top-1/2 z-10 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-rose-500/35 bg-rose-950/50 px-3 py-2 text-xs font-semibold leading-relaxed text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`w-full rounded-xl py-3 font-display text-base font-black italic text-slate-950 transition-transform active:scale-[0.98] disabled:opacity-60 cursor-pointer ${
                mode === 'register'
                  ? 'bg-amber-400 shadow-[0_3px_0_#b45309] hover:bg-amber-300'
                  : 'bg-sky-400 shadow-[0_3px_0_#0369a1] hover:bg-sky-300'
              }`}
            >
              {busy
                ? 'Conectando…'
                : mode === 'register'
                  ? 'Criar e salvar online'
                  : 'Entrar'}
            </button>
          </form>

          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <span className="h-px flex-1 bg-white/10" />
            <span>ou</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-900 py-2.5 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            <LogIn className="h-4 w-4 text-sky-300" />
            Continuar com Google
          </button>
        </div>
      </div>
    </div>
  );
}
