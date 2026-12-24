import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { LogIn, Send, Trash2 } from 'lucide-react';
import {
  deleteGlobalChatMessage,
  sendGlobalChatMessage,
  type GlobalChatRow,
} from '../game/cloud';
import { CHARACTER_SKINS, type CharacterSkinId } from '../game/types';

interface GlobalChatPanelProps {
  messages: GlobalChatRow[];
  user: FirebaseUser | null;
  selectedSkin: CharacterSkinId;
  bestScore: number;
  loading: boolean;
  error: string | null;
  onOpenAuth: () => void;
}

const QUICK_CHIPS = ['🔥 Boa!', 'GG!', 'Bora No Coin!', '🚀 Recorde!', '💀 Moeda!'];

function formatClock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function GlobalChatPanel({
  messages,
  user,
  selectedSkin,
  bestScore,
  loading,
  error,
  onOpenAuth,
}: GlobalChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const sendMessage = async (textToSend: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const clean = textToSend.trim();
    if (!clean || sending) return;
    if (Date.now() < cooldownUntil) {
      setSendError('Calma! Espere um instante antes de mandar outra mensagem.');
      return;
    }

    setSending(true);
    setSendError(null);
    try {
      await sendGlobalChatMessage(user, clean, selectedSkin, bestScore);
      setDraft('');
      setCooldownUntil(Date.now() + 1400);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Quota exceeded')) {
        setSendError('Limite diário gratuito do chat atingido. Volta amanhã.');
      } else {
        setSendError('Não foi possível enviar a mensagem agora.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(draft);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteGlobalChatMessage(id);
    } catch {
      setSendError('Não foi possível apagar a mensagem.');
    }
  };

  return (
    <div className="flex h-[44vh] min-h-[260px] flex-col gap-2.5">
      {/* Scrollable message stream */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-400">Conectando ao chat global…</p>
        ) : error ? (
          <p className="rounded-xl border border-rose-500/30 bg-rose-950/35 p-4 text-center text-xs font-semibold text-rose-200">
            {error}
          </p>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            Nenhuma mensagem ainda. Mande o primeiro salve!
          </p>
        ) : (
          messages.map((m) => {
            const isMine = user?.uid === m.authorId;
            const skinSwatch =
              CHARACTER_SKINS.find((s) => s.id === m.skinId)?.swatch || CHARACTER_SKINS[0].swatch;
            return (
              <div
                key={m.id}
                className={`group flex items-start gap-2.5 rounded-xl px-3 py-2 ${
                  isMine ? 'bg-sky-950/55 border border-sky-400/25' : 'bg-slate-900/75 border border-white/5'
                }`}
              >
                <span
                  className="mt-0.5 h-7 w-7 shrink-0 rounded-lg border border-white/20"
                  style={{ background: skinSwatch }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 min-w-0 text-xs">
                      <span
                        className={`truncate font-extrabold ${
                          isMine ? 'text-sky-300' : 'text-amber-300'
                        }`}
                      >
                        {m.authorName}
                      </span>
                      {m.bestScore > 0 && (
                        <span className="hidden sm:inline shrink-0 text-[10px] font-semibold text-slate-400 tabular-nums">
                          · {m.bestScore.toLocaleString('pt-BR')} pts
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                        {formatClock(m.createdAtMs)}
                      </span>
                      {isMine && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(m.id)}
                          aria-label="Apagar mensagem"
                          className="p-0.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-0.5 break-words text-sm leading-snug text-slate-100">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {sendError && (
        <p className="text-[11px] font-semibold text-rose-300 px-1">{sendError}</p>
      )}

      {/* Composer or Sign-in CTA */}
      {user ? (
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void sendMessage(chip)}
                disabled={sending}
                className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 border border-white/10 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Escreva no chat global…"
              maxLength={200}
              className="flex-1 rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Enviar mensagem"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 transition-transform hover:bg-amber-300 active:scale-95 disabled:opacity-45 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenAuth}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-xs font-black text-slate-950 shadow-[0_3px_0_#b45309] transition-transform hover:bg-amber-300 active:translate-y-0.5 cursor-pointer"
        >
          <LogIn className="h-4 w-4" />
          Entrar ou criar conta para mandar mensagem
        </button>
      )}
    </div>
  );
}
