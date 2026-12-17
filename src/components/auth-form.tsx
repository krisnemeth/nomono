"use client";
import Link from "next/link";
import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { authClient } from "@/lib/auth-client";

export type View = "sign-in" | "sign-up" | "forgot-password";
const COPY: Record<View, { title: string; action: string }> = {
  "sign-in": { title: "Welcome back", action: "Sign in" },
  "sign-up": { title: "Start your library", action: "Create account" },
  "forgot-password": { title: "Reset your password", action: "Email me a code" },
};
const EXISTS = "There's already an account with that email. Try signing in.";
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match. Check them and try again.",
  USER_ALREADY_EXISTS: EXISTS, USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: EXISTS,
  INVALID_OTP: "That code isn't right. Check the email and try again.",
  OTP_EXPIRED: "That code has expired. Ask for a new one.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters for your password.",
};

const Field = ({ label, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) => (
  <label className="block font-semibold">{label}<input {...rest} required className="field mt-1 font-normal" />{hint && <span className="mt-1 block text-[15px] font-normal text-soft">{hint}</span>}</label>
);

export function AuthForm({ view }: { view: View }) {
  const copy = COPY[view];
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [sentTo, setSentTo] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), get = (k: string) => String(d.get(k) ?? "");
    const email = sentTo || get("email").trim(), password = get("password");
    setBusy(true);
    setError("");
    try {
      const { error } =
        view === "sign-in" ? await authClient.signIn.email({ email, password })
          : view === "sign-up" ? await authClient.signUp.email({ email, password, name: get("name").trim() })
            : !sentTo ? await authClient.emailOtp.sendVerificationOtp({ email, type: "forget-password" })
              : await authClient.emailOtp.resetPassword({ email, otp: get("otp").trim(), password });
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
      if (view === "forgot-password" && !sentTo) { setSentTo(email); setBusy(false); return; }
      if (view === "forgot-password") await authClient.signIn.email({ email, password });
      // A full load, so the server sees the new session everywhere at once.
      location.assign("/library");
    } catch (err) {
      const { code, message } = err as Error & { code?: string };
      setError(MESSAGES[code ?? ""] ?? (message || "Something went wrong. Try again."));
      setBusy(false);
    }
  };
  const link = "inline-flex min-h-11 items-center underline underline-offset-4";
  return (
    <main className="pt-safe pb-safe grid min-h-dvh lg:grid-cols-[1.2fr_1fr]">
      <div className="flex flex-col justify-between bg-accent p-6 text-on sm:p-10">
        <p className="brand text-[clamp(2.4rem,11vw,7.5rem)] lg:text-[clamp(3rem,7.6vw,7.5rem)]">nomono</p>
        <p className="mt-10 max-w-[18ch] text-balance text-[clamp(1.25rem,1rem+1.6vw,2.25rem)] leading-tight font-semibold">Your own audiobooks, on every device, online or off.</p>
      </div>
      <div className="flex flex-col justify-center bg-sheet px-6 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-[380px]">
          <h1 className="text-[32px]">{copy.title}</h1>
          {sentTo && <p className="mt-3">If {sentTo} has an account, a code is on its way there.</p>}
          <form onSubmit={submit} className="mt-7 space-y-4">
            {view === "sign-up" && <Field name="name" label="Name" maxLength={80} autoComplete="name" />}
            {!sentTo && <Field name="email" label="Email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} />}
            {sentTo && <Field name="otp" label="Code from the email" inputMode="numeric" autoComplete="one-time-code" />}
            {(view !== "forgot-password" || sentTo) && (
              <Field name="password" label={sentTo ? "New password" : "Password"} type="password" minLength={view === "sign-in" ? undefined : 8}
                autoComplete={view === "sign-in" ? "current-password" : "new-password"} hint={view === "sign-in" ? undefined : "At least 8 characters."} />
            )}
            {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
            <button disabled={busy} className="btn btn-main shape min-h-13 w-full">{sentTo ? "Set new password" : copy.action}</button>
          </form>
          <div className="mt-5 flex flex-wrap justify-between gap-x-6">
            {view === "sign-in" ? <><Link className={link} href="/auth/sign-up">Create an account</Link><Link className={link} href="/auth/forgot-password">Forgot password?</Link></>
              : <Link className={link} href="/auth/sign-in">Sign in instead</Link>}
          </div>
        </div>
      </div>
    </main>
  );
}
