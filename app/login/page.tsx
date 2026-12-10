"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
    const router = useRouter();
    const [isSignup, setIsSignup] = useState(false);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setLoading(true);
        setMessage("");

        try {
            const supabase = createClient();

            if (isSignup) {
                const { data, error } = await supabase.auth.signUp({
                    email,
                    password,
                });

                if (error) throw error;

                if (data.session) {
                    router.push("/");
                    router.refresh();
                } else {
                    setMessage("Account created! Check your email to confirm your account.");
                }
            } else {
                const { error } = await supabase.auth.signInWithPassword({
                    email,
                    password,
                });

                if (error) throw error;

                router.push("/");
                router.refresh();
            }
        } catch (error) {
            setMessage(
                error instanceof Error ? error.message : "Something went wrong."
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080910] px-5 py-12 text-white">
            <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-violet-600/20 blur-[110px]" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-fuchsia-600/10 blur-[120px]" />

            <div className="relative w-full max-w-md rounded-[2rem] border border-white/10 bg-[#11131b]/95 p-7 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-9">
                <div className="mb-9 text-center">
                    <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-3xl shadow-lg shadow-violet-500/25">
                        💸
                    </div>
                    <h1 className="text-3xl font-black tracking-tight">
                        Money<span className="text-violet-400">Mate</span>
                    </h1>
                    <p className="mt-2 text-sm text-gray-400">
                        Your money, your rules. Build smarter habits. ✨
                    </p>
                </div>

                <div className="mb-7">
                    <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-violet-400">
                        {isSignup ? "Get started" : "Welcome back"}
                    </p>
                    <h2 className="text-2xl font-bold tracking-tight text-white">
                        {isSignup ? "Create your account" : "Log in to MoneyMate"}
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-gray-400">
                        {isSignup
                            ? "Start your journey to smarter money habits."
                            : "Your money dashboard is just one step away."}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label htmlFor="email" className="mb-2 block text-sm font-semibold text-gray-200">
                            Email address
                        </label>
                        <input
                            id="email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full rounded-xl border border-white/10 bg-[#0b0d14] px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-gray-600 hover:border-white/20 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10"
                        />
                    </div>

                    <div>
                        <label htmlFor="password" className="mb-2 block text-sm font-semibold text-gray-200">
                            Password
                        </label>
                        <input
                            id="password"
                            type="password"
                            required
                            minLength={8}
                            autoComplete={isSignup ? "new-password" : "current-password"}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="At least 8 characters"
                            className="w-full rounded-xl border border-white/10 bg-[#0b0d14] px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-gray-600 hover:border-white/20 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10"
                        />
                    </div>

                    {message && (
                        <p role="status" className="rounded-xl border border-violet-400/20 bg-violet-500/10 p-3 text-sm leading-5 text-violet-200">
                            {message}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 py-3.5 font-bold text-white shadow-lg shadow-violet-900/30 transition hover:-translate-y-0.5 hover:brightness-110 disabled:translate-y-0 disabled:opacity-50"
                    >
                        {loading
                            ? "Please wait..."
                            : isSignup
                                ? "Create account →"
                                : "Login →"}
                    </button>
                </form>

                <div className="mt-7 border-t border-white/[0.07] pt-6 text-center text-sm text-gray-400">
                    {isSignup ? "Already have an account?" : "Don't have an account?"}
                    <button
                        type="button"
                        onClick={() => {
                            setIsSignup(!isSignup);
                            setMessage("");
                        }}
                        className="ml-2 font-bold text-violet-300 transition hover:text-fuchsia-300"
                    >
                        {isSignup ? "Log in" : "Sign up"}
                    </button>
                </div>
            </div>
        </main>
    );
}
