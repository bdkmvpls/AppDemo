import { useState, type FormEvent } from "react";
import { KeyRound, LogIn } from "lucide-react";

type DemoLoginProps = {
  onLogin: (email: string, password: string) => boolean;
};

export function DemoLogin({ onLogin }: DemoLoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (onLogin(email.trim(), password)) {
      setError("");
      return;
    }
    setError("Email or password is incorrect.");
  }

  return (
    <div className="flex min-h-[65vh] items-center justify-center">
      <section className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#10131d]/90 px-6 py-8 sm:px-8">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300">
          <KeyRound size={20} />
        </div>
        <h1 className="text-xl font-semibold text-white">Client demo login</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          Sign in with one of the demo accounts to explore the dashboard.
        </p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block text-sm text-slate-300">
            Email
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-white outline-none transition placeholder:text-slate-600 focus:border-violet-400/50"
              placeholder="client01@example.com"
            />
          </label>
          <label className="block text-sm text-slate-300">
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-white outline-none transition placeholder:text-slate-600 focus:border-violet-400/50"
              placeholder="Enter your demo password"
            />
          </label>
          {error && <p className="text-sm text-rose-300">{error}</p>}
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-violet-400"
          >
            <LogIn size={16} />
            Sign in
          </button>
        </form>
        <p className="mt-5 text-xs leading-5 text-slate-500">
          Demo access only. These credentials are included in the frontend and do not provide real security.
        </p>
      </section>
    </div>
  );
}
