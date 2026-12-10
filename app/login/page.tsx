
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
        <main className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
            <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl">
                <div className="mb-8 text-center">
                    <div className="mb-4 text-5xl">💰</div>
                    <h1 className="text-3xl font-black text-slate-900">MoneyMate</h1>
                    <p className="mt-2 text-slate-500">Your money, your rules. 💚</p>
                </div>

                <h2 className="mb-2 text-2xl font-bold text-slate-900">
                    {isSignup ? "Create your account" : "Welcome back!"}
                </h2>

                <p className="mb-6 text-sm text-slate-500">
                    {isSignup
                        ? "Start your journey to smarter money habits."
                        : "Log in to manage your money."}
                </p>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-700">
                            Email address
                        </label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-emerald-400"
                        />
                    </div>

                    <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-700">
                            Password
                        </label>
                        <input
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="At least 8 characters"
                            className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-emerald-400"
                        />
                    </div>

                    {message && (
                        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                            {message}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-xl bg-slate-900 py-4 font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                        {loading
                            ? "Please wait..."
                            : isSignup
                                ? "Create Account →"
                                : "Login →"}
                    </button>
                </form>

                <div className="mt-6 text-center text-sm text-slate-500">
                    {isSignup ? "Already have an account?" : "Don't have an account?"}
                    <button
                        type="button"
                        onClick={() => {
                            setIsSignup(!isSignup);
                            setMessage("");
                        }}
                        className="ml-2 font-bold text-emerald-600"
                    >
                        {isSignup ? "Login" : "Sign Up"}
                    </button>
                </div>
            </div>
        </main>
    );
}
