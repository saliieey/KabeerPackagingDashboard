import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from "lucide-react";
import { KLogo } from "./KLogo";

type LoginScreenProps = {
  onSignIn: (email: string, password: string) => Promise<string | null>;
};

export function LoginScreen({ onSignIn }: LoginScreenProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Please enter your staff email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const errMsg = await onSignIn(email.trim(), password);
    if (errMsg) setError(errMsg);
    setSubmitting(false);
  };

  return (
    <div className="bg-board flex min-h-screen items-center justify-center p-4">
      <div className="animate-slideUp w-full max-w-md overflow-hidden rounded-2xl border-[3px] border-black bg-white shadow-[8px_8px_0_#0f172a]">
        <div className="bg-[#1e4fa3] px-6 py-6 text-white">
          <div className="flex items-center gap-4">
            <KLogo size={60} />
            <div>
              <h1 className="font-display text-xl font-black leading-none tracking-wide">
                KABEER PACKAGING SPC
              </h1>
              <p className="font-arabic mt-1 text-base font-bold leading-tight text-white/95">
                كبير للتعبئة والتغليف ش.ش.و
              </p>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/75">
                Live Production Board
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-[#1e4fa3]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Authorized company staff sign-in. Changes sync live across all devices.</span>
          </div>

          {error && (
            <div className="rounded-lg border-2 border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-widest text-slate-500">
              Staff Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@kabeerpackaging.com"
                className="w-full rounded-lg border-2 border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-semibold outline-none transition focus:border-[#1e4fa3] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-widest text-slate-500">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-lg border-2 border-slate-200 bg-slate-50 py-2.5 pl-9 pr-10 text-sm font-semibold outline-none transition focus:border-[#1e4fa3] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-black py-3 text-sm font-extrabold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Signing in…
              </>
            ) : (
              "Sign In to Production Board"
            )}
          </button>

          <p className="pt-1 text-center text-[11px] font-semibold text-slate-400">
            Accounts are managed by your company admin. Public sign-up is disabled.
          </p>
        </form>
      </div>
    </div>
  );
}
