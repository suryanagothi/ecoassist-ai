import { useState, type FormEvent } from 'react';
import { Mail, LogOut, X, UserCheck, ShieldAlert } from 'lucide-react';
import {
  deriveNameFromEmail,
  isValidGmail,
  type UserAccount,
} from '../lib/memory';

interface AuthModalProps {
  open: boolean;
  currentUser: UserAccount | null;
  savedAccounts: UserAccount[];
  onSignIn: (account: UserAccount) => void;
  onSignOut: () => void;
  onClose: () => void;
}

export function AuthModal({
  open,
  currentUser,
  savedAccounts,
  onSignIn,
  onSignOut,
  onClose,
}: AuthModalProps) {
  const [email, setEmail] = useState(currentUser?.email || '');
  const [name, setName] = useState(currentUser?.name || '');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    if (!isValidGmail(cleanedEmail)) {
      setError('Please enter a valid Gmail address (e.g., student@gmail.com).');
      return;
    }
    setError(null);
    onSignIn({
      email: cleanedEmail,
      name: name.trim() || deriveNameFromEmail(cleanedEmail),
      signedInAt: Date.now(),
    });
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in with Gmail"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#122019]/45 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-3xl border border-[#D4E0D4] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1B3227]">
              {currentUser ? 'Gmail Account' : 'Sign in with Gmail'}
            </h2>
            <p className="mt-0.5 text-xs text-[#4E6558]">
              Saves your chat history, actions &amp; reinforcement feedback per account
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="rounded-full p-1.5 text-[#556B5F] hover:bg-[#EEF3EC] hover:text-[#1B3227]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#D7E4D8] bg-[#F2F7F1] px-3 py-2 text-[11px] text-[#355041]">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
          <span>
            Local Gmail profile mode — no password is collected or sent externally. Your history &amp; feedback stay private in this browser.
          </span>
        </div>

        {currentUser ? (
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#CBE0CF] bg-[#EEF7F1] p-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2D6A4F] text-sm font-bold text-white">
                {currentUser.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#1B3227]">
                  {currentUser.name}
                </p>
                <p className="truncate text-xs text-[#4E6558]">{currentUser.email}</p>
              </div>
              <UserCheck className="h-5 w-5 shrink-0 text-[#2D6A4F]" />
            </div>

            <button
              type="button"
              onClick={() => {
                onSignOut();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5C9C4] bg-[#FDF5F3] py-2.5 text-xs font-semibold text-[#8C3B2D] transition hover:bg-[#F9E8E4]"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="gmail-input"
                className="mb-1 block text-xs font-semibold text-[#1B3227]"
              >
                Gmail Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B8073]" />
                <input
                  id="gmail-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  placeholder="yourname@gmail.com"
                  className="w-full rounded-xl border-2 border-[#CBD8CB] bg-[#FAFBF9] py-2.5 pr-3 pl-9 text-sm text-[#1B3227] focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="name-input"
                className="mb-1 block text-xs font-semibold text-[#1B3227]"
              >
                Display Name <span className="font-normal text-[#6B8073]">(optional)</span>
              </label>
              <input
                id="name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Priya"
                className="w-full rounded-xl border border-[#CBD8CB] bg-[#FAFBF9] px-3 py-2 text-sm text-[#1B3227] focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-[#EBC9C5] bg-[#FDF4F2] px-3 py-1.5 text-xs text-[#8E352A]">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2D6A4F] to-[#1D6F8A] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-105"
            >
              <Mail className="h-4 w-4" /> Continue with Gmail
            </button>
          </form>
        )}

        {savedAccounts.length > 0 && (
          <div className="mt-5 border-t border-[#E4ECE3] pt-3">
            <p className="mb-2 text-[11px] font-semibold text-[#5B7265]">
              Switch saved profile
            </p>
            <div className="space-y-1.5">
              {savedAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    onSignIn(acc);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                    currentUser?.email === acc.email
                      ? 'border-[#2D6A4F] bg-[#EEF7F1]'
                      : 'border-[#E2EAE1] bg-[#FAFBF9] hover:bg-[#EEF3EC]'
                  }`}
                >
                  <span className="font-semibold text-[#1B3227]">{acc.name}</span>
                  <span className="text-[#5B7265]">{acc.email}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
