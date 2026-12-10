
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Transaction = {
  id: number;
  name: string;
  category: string;
  type: "income" | "expense";
  amount: number;
  transaction_date: string;
};

type PlayerStats = {
  user_id: string;
  xp: number;
  level: number;
  current_streak: number;
  longest_streak: number;
  last_active_date: string | null;
};

type Achievement = {
  achievement_key: string;
  unlocked_at: string;
};

const achievementDefinitions = [
  { key: "first_transaction", title: "First Step", description: "Add your first transaction", icon: "🌱" },
  { key: "ten_transactions", title: "Money Tracker", description: "Record 10 transactions", icon: "🧾" },
  { key: "fifty_transactions", title: "Money Master", description: "Record 50 transactions", icon: "🏆" },
  { key: "first_income", title: "Money In", description: "Record your first income", icon: "💸" },
  { key: "five_categories", title: "Explorer", description: "Spend in 5 different categories", icon: "🧭" },
];

const categories = [
  "Food",
  "Transport",
  "Shopping",
  "Entertainment",
  "Education",
  "Health",
  "Bills",
  "Other",
];

const emojis: Record<string, string> = {
  Food: "🍔",
  Transport: "🚌",
  Shopping: "🛍️",
  Entertainment: "🎮",
  Education: "📚",
  Health: "💊",
  Bills: "💡",
  Other: "✨",
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

function localDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function Dashboard() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [playerStats, setPlayerStats] = useState<PlayerStats | null>(null);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [gameMessage, setGameMessage] = useState("");
  const [originalTheme, setOriginalTheme] = useState(false);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("moneymate-theme");
    if (savedTheme === "original") setOriginalTheme(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.moneymateTheme = originalTheme ? "original" : "cream";
    window.localStorage.setItem("moneymate-theme", originalTheme ? "original" : "cream");
  }, [originalTheme]);

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState("Food");
  const [today, setToday] = useState("");
  const [transactionDate, setTransactionDate] = useState("");

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const [receipt, setReceipt] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState("");

  useEffect(() => {
    const todayValue = localDate();
    setToday(todayValue);
    setTransactionDate(todayValue);

    async function loadDashboard() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      setEmail(user.email || "");

      // Create the player's stats row the first time they open the dashboard.
      const { data: statsData, error: statsError } = await supabase
        .from("player_stats")
        .upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true })
        .select()
        .maybeSingle();

      let stats = statsData as PlayerStats | null;

      // If the row already existed, read it after the no-op upsert.
      if (!stats && !statsError) {
        const { data: existingStats } = await supabase
          .from("player_stats")
          .select("*")
          .eq("user_id", user.id)
          .single();
        stats = existingStats as PlayerStats | null;
      }

      if (stats) {
        const today = localDate();
        if (stats.last_active_date !== today) {
          const yesterdayDate = new Date();
          yesterdayDate.setDate(yesterdayDate.getDate() - 1);
          const yesterday = `${yesterdayDate.getFullYear()}-${String(
            yesterdayDate.getMonth() + 1
          ).padStart(2, "0")}-${String(yesterdayDate.getDate()).padStart(2, "0")}`;
          const streak = stats.last_active_date === yesterday
            ? stats.current_streak + 1
            : 1;
          const xp = stats.xp + 5;
          const level = Math.floor(xp / 100) + 1;

          const { data: updatedStats } = await supabase
            .from("player_stats")
            .update({
              xp,
              level,
              current_streak: streak,
              longest_streak: Math.max(stats.longest_streak, streak),
              last_active_date: today,
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", user.id)
            .select()
            .single();

          if (updatedStats) {
            stats = updatedStats as PlayerStats;
            setGameMessage("+5 XP for checking in today!");
          }
        }
        setPlayerStats(stats);
      }

      const { data: achievementData } = await supabase
        .from("user_achievements")
        .select("achievement_key, unlocked_at")
        .eq("user_id", user.id);
      setAchievements((achievementData || []) as Achievement[]);

      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("transaction_date", { ascending: false });

      if (error) {
        setMessage("Could not load transactions: " + error.message);
      } else {
        setTransactions((data || []) as Transaction[]);
      }

      setLoading(false);
    }

    loadDashboard();
  }, [router, supabase]);

  useEffect(() => {
    return () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    };
  }, [receiptPreview]);

  const income = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const expenses = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const balance = income - expenses;

  const savingsRate =
    income > 0 ? Math.max(0, ((income - expenses) / income) * 100) : 0;

  const currentMonth = today.slice(0, 7);

  const thisMonthTransactions = transactions.filter(
    (t) => t.transaction_date?.slice(0, 7) === currentMonth
  );

  const monthlyIncome = thisMonthTransactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const monthlyExpenses = thisMonthTransactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const categoryTotals = categories
    .map((cat) => ({
      name: cat,
      amount: transactions
        .filter((t) => t.type === "expense" && t.category === cat)
        .reduce((sum, t) => sum + Number(t.amount), 0),
    }))
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const maxCategory = Math.max(
    ...categoryTotals.map((item) => item.amount),
    1
  );

  const lastSixMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(`${today || "2000-01-01"}T12:00:00`);
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));

    const key = `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, "0")}`;

    const monthTransactions = transactions.filter(
      (t) => t.transaction_date?.slice(0, 7) === key
    );

    return {
      label: date.toLocaleDateString("en-IN", { month: "short" }),
      income: monthTransactions
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + Number(t.amount), 0),
      expenses: monthTransactions
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + Number(t.amount), 0),
    };
  });

  const maxMonthlyValue = Math.max(
    ...lastSixMonths.flatMap((m) => [m.income, m.expenses]),
    1
  );

  const topCategory = categoryTotals[0];

  const insights = (() => {
    if (transactions.length === 0) {
      return "Add your first transaction to unlock your personal money insights.";
    }

    if (monthlyIncome === 0 && monthlyExpenses === 0) {
      return "No transactions recorded this month yet. Start tracking your money!";
    }

    if (monthlyExpenses > monthlyIncome && monthlyIncome > 0) {
      return "Your spending is higher than your income this month. Consider reducing non-essential purchases.";
    }

    if (topCategory) {
      return `Your biggest spending category is ${topCategory.name}, with ${money(
        topCategory.amount
      )} spent in total.`;
    }

    if (monthlyIncome > monthlyExpenses) {
      return "Great job! Your income is higher than your expenses this month.";
    }

    return "Keep tracking your transactions to discover more about your money habits.";
  })();

  async function awardTransactionXp(userId: string, updatedTransactions: Transaction[]) {
    const { data: currentStats, error: readError } = await supabase
      .from("player_stats")
      .select("*")
      .eq("user_id", userId)
      .single();

    if (readError || !currentStats) {
      setGameMessage("Transaction saved, but XP could not be updated. Please refresh.");
      return;
    }

    const xp = Number(currentStats.xp) + 10;
    const level = Math.floor(xp / 100) + 1;
    const { data: updatedStats, error: updateError } = await supabase
      .from("player_stats")
      .update({ xp, level, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .select()
      .single();

    if (updateError) {
      setGameMessage("Transaction saved, but XP could not be updated: " + updateError.message);
      return;
    }

    setPlayerStats(updatedStats as PlayerStats);
    setGameMessage("+10 XP earned! Keep going!");

    const keys: string[] = [];
    if (updatedTransactions.length >= 1) keys.push("first_transaction");
    if (updatedTransactions.length >= 10) keys.push("ten_transactions");
    if (updatedTransactions.length >= 50) keys.push("fifty_transactions");
    if (updatedTransactions.some((transaction) => transaction.type === "income")) {
      keys.push("first_income");
    }
    const usedCategories = new Set(
      updatedTransactions
        .filter((transaction) => transaction.type === "expense")
        .map((transaction) => transaction.category)
    );
    if (usedCategories.size >= 5) keys.push("five_categories");

    if (keys.length > 0) {
      await supabase
        .from("user_achievements")
        .upsert(
          keys.map((achievement_key) => ({ user_id: userId, achievement_key })),
          { onConflict: "user_id,achievement_key", ignoreDuplicates: true }
        );

      const { data: unlocked } = await supabase
        .from("user_achievements")
        .select("achievement_key, unlocked_at")
        .eq("user_id", userId);
      setAchievements((unlocked || []) as Achievement[]);
    }
  }

  async function addTransaction(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    const numericAmount = Number(amount);

    if (
      !name.trim() ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      !transactionDate
    ) {
      setMessage("Please enter a valid name, amount and date.");
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    setSaving(true);

    const { data, error } = await supabase
      .from("transactions")
      .insert({
        user_id: user.id,
        name: name.trim(),
        amount: numericAmount,
        type,
        category,
        transaction_date: transactionDate,
      })
      .select()
      .single();

    if (error) {
      setMessage("Could not save transaction: " + error.message);
    } else if (data) {
      const updatedTransactions = [data as Transaction, ...transactions].sort((a, b) =>
        b.transaction_date.localeCompare(a.transaction_date)
      );
      setTransactions(updatedTransactions);
      await awardTransactionXp(user.id, updatedTransactions);
      setName("");
      setAmount("");
      setMessage("Transaction added successfully!");
    }

    setSaving(false);
  }

  async function deleteTransaction(id: number) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this transaction?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage("Could not delete transaction: " + error.message);
    } else {
      setTransactions((previous) =>
        previous.filter((transaction) => transaction.id !== id)
      );
    }
  }

  function selectReceipt(file?: File) {
    setScanMessage("");

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setScanMessage("Please choose a JPG, PNG, or WebP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setScanMessage("Your receipt image must be smaller than 5 MB.");
      return;
    }

    setReceipt(file);
    setReceiptPreview(URL.createObjectURL(file));
  }

  function clearReceipt() {
    setReceipt(null);
    setReceiptPreview("");
    setScanMessage("");
  }

  async function scanReceipt() {
    if (!receipt) {
      setScanMessage("Please select a receipt first.");
      return;
    }

    setScanning(true);
    setScanMessage("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setScanMessage("Please log in again.");
        return;
      }

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(",")[1]);
        };

        reader.onerror = () => reject(new Error("Could not read image."));
        reader.readAsDataURL(receipt);
      });

      const response = await fetch("/api/scan-receipt", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          image: base64,
          mimeType: receipt.type,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Receipt scanning failed.");
      }

      setName(result.name || "");
      setAmount(result.amount > 0 ? String(result.amount) : "");
      setCategory(
        categories.includes(result.category) ? result.category : "Other"
      );
      setType("expense");

      if (result.date) {
        setTransactionDate(result.date);
      }

      setScanMessage(
        `Receipt scanned! Confidence: ${result.confidence}. Review the details in the form before saving.`
      );
    } catch (error) {
      setScanMessage(
        error instanceof Error ? error.message : "Could not scan receipt."
      );
    } finally {
      setScanning(false);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  const currentXp = playerStats?.xp ?? 0;
  const currentLevel = playerStats?.level ?? 1;
  const xpWithinLevel = currentXp % 100;
  const unlockedAchievementKeys = new Set(
    achievements.map((achievement) => achievement.achievement_key)
  );

  const card =
    "rounded-3xl border border-[#2A0F0D]/15 bg-[#FFF9F1] shadow-xl shadow-[#2A0F0D]/[0.06]";

  const input =
    "w-full rounded-xl border border-[#2A0F0D]/15 bg-[#FFFDF9] p-3 text-sm text-[#2A0F0D] outline-none transition placeholder:text-[#9A7C70] focus:border-[#8E2A2C]";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F1E7] text-[#2A0F0D]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-[#8E2A2C]/20 border-t-[#8E2A2C]" />
          <p className="font-semibold text-[#5E4038]">
            Loading MoneyMate...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F1E7] text-[#2A0F0D] selection:bg-[#8E2A2C]/30">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8E2A2C] to-[#2A0F0D] text-2xl shadow-lg shadow-[#8E2A2C]/10">
              💸
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight">
                Money<span className="text-[#8E2A2C]">Mate</span>
              </h1>
              <p className="text-xs text-[#795E55]">
                Your money. Your future.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setOriginalTheme((current) => !current)}
              aria-label={originalTheme ? "Switch to cream theme" : "Switch to original dark theme"}
              aria-pressed={originalTheme}
              className="rounded-xl border border-[#8E2A2C]/25 bg-[#8E2A2C]/[0.08] px-3 py-2 text-sm font-bold text-[#8E2A2C] shadow-sm transition hover:bg-[#8E2A2C]/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8E2A2C]"
            >
              {originalTheme ? "☀️ Cream theme" : "🌙 Original theme"}
            </button>
            <div className="hidden max-w-48 items-center gap-2 rounded-full border border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.04] px-4 py-2 sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="truncate text-xs text-[#795E55]">
                {email}
              </span>
            </div>

            <button
              onClick={logout}
              className="rounded-xl border border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.04] px-4 py-2 text-sm font-semibold text-[#5E4038] transition hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-300"
            >
              Log out ↗
            </button>
          </div>
        </header>

        {/* Welcome */}
        <div className="mb-6">
          <p className="text-sm font-medium text-[#8E2A2C]">
            YOUR FINANCIAL SPACE
          </p>
          <h2 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">
            Welcome back<span className="text-[#8E2A2C]">.</span>
          </h2>
          <p className="mt-2 text-sm text-[#795E55]">
            Here's what's happening with your money.
          </p>
        </div>

        {/* Gamification */}
        <section className={`${card} relative mb-6 overflow-hidden p-5 sm:p-6`}>
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-fuchsia-500/10 blur-[70px]" />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold tracking-[0.2em] text-[#8E2A2C]">
                  YOUR MONEY JOURNEY
                </p>
                <h2 className="mt-1 text-xl font-black">Level {currentLevel} · Money Explorer</h2>
                <p className="mt-1 text-xs text-[#795E55]">
                  Earn XP by checking in and recording your money activity.
                </p>
              </div>
              <div className="rounded-2xl border border-[#8E2A2C]/20 bg-[#8E2A2C]/10 px-4 py-3 text-right">
                <p className="text-2xl font-black text-[#6F1D20]">{currentXp} XP</p>
                <p className="text-[11px] text-[#795E55]">Total experience</p>
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#5E4038]">Progress to level {currentLevel + 1}</span>
                <span className="text-[#8E2A2C]">{xpWithinLevel}/100 XP</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-[#2A0F0D]/[0.06]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8E2A2C] to-[#B66B60] transition-all duration-700"
                  style={{ width: `${xpWithinLevel}%` }}
                />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-orange-400/15 bg-orange-400/[0.06] p-3">
                <p className="text-xl">🔥</p>
                <p className="mt-1 text-xl font-black text-orange-200">{playerStats?.current_streak ?? 0} days</p>
                <p className="text-xs text-[#795E55]">Current streak</p>
              </div>
              <div className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.06] p-3">
                <p className="text-xl">🏅</p>
                <p className="mt-1 text-xl font-black text-amber-200">{playerStats?.longest_streak ?? 0} days</p>
                <p className="text-xs text-[#795E55]">Best streak</p>
              </div>
              <div className="col-span-2 rounded-2xl border border-[#8E2A2C]/15 bg-[#8E2A2C]/[0.06] p-3 sm:col-span-1">
                <p className="text-xl">🎖️</p>
                <p className="mt-1 text-xl font-black text-[#6F1D20]">
                  {achievements.length}/{achievementDefinitions.length}
                </p>
                <p className="text-xs text-[#795E55]">Badges unlocked</p>
              </div>
            </div>

            {gameMessage && (
              <p className="mt-4 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.06] px-3 py-2 text-sm font-semibold text-emerald-300">
                ✨ {gameMessage}
              </p>
            )}

            <div className="mt-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-bold">Achievement badges</h3>
                <span className="text-xs text-[#795E55]">Keep collecting!</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {achievementDefinitions.map((item) => {
                  const unlocked = unlockedAchievementKeys.has(item.key);
                  return (
                    <div
                      key={item.key}
                      className={`rounded-2xl border p-3 ${unlocked
                          ? "border-amber-300/20 bg-amber-300/[0.07]"
                          : "border-[#2A0F0D]/10 bg-white/[0.02] opacity-60"
                        }`}
                      title={item.description}
                    >
                      <p className="text-2xl">{unlocked ? item.icon : "🔒"}</p>
                      <p className={`mt-2 text-xs font-bold ${unlocked ? "text-amber-200" : "text-[#795E55]"}`}>
                        {item.title}
                      </p>
                      <p className="mt-1 text-[10px] leading-4 text-[#795E55]">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Balance card */}
        <section className="relative mb-6 overflow-hidden rounded-[2rem] border border-[#2A0F0D]/15 bg-gradient-to-br from-[#F2E8DA] via-[#F8F1E7] to-[#FFF9F1] p-6 shadow-xl shadow-[#2A0F0D]/[0.08] sm:p-9">
          <div className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-[#8E2A2C]/[0.07] blur-[80px]" />
          <div className="pointer-events-none absolute -bottom-28 left-1/3 h-60 w-60 rounded-full bg-[#D8B9A8]/[0.20] blur-[80px]" />

          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-bold tracking-wide text-[#795E55]">
                TOTAL BALANCE
              </p>
              <span className="rounded-full border border-[#52765A]/25 bg-[#52765A]/10 px-3 py-1 text-xs font-bold text-[#315B3B]">
                ● Live overview
              </span>
            </div>

            <h3 className="mt-4 break-words text-4xl font-black tracking-tight text-[#2A0F0D] sm:text-6xl">
              {money(balance)}
            </h3>

            <p className="mt-3 text-sm font-medium text-[#795E55]">
              Your income minus your expenses
            </p>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:max-w-xl sm:gap-5">
              <div className="rounded-2xl border border-[#2A0F0D]/10 bg-white/70 p-4 shadow-sm backdrop-blur-md">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#795E55]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#52765A]/10 text-[#315B3B]">
                    ↗
                  </span>
                  Income
                </div>
                <p className="break-words text-xl font-black text-[#276749] sm:text-2xl">
                  {money(income)}
                </p>
              </div>

              <div className="rounded-2xl border border-[#2A0F0D]/10 bg-white/70 p-4 shadow-sm backdrop-blur-md">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#795E55]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#A83232]/10 text-[#9B2C36]">
                    ↘
                  </span>
                  Expenses
                </div>
                <p className="break-words text-xl font-black text-[#9B2C36] sm:text-2xl">
                  {money(expenses)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Stats */}
        <section className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className={`${card} p-5 transition hover:-translate-y-1 hover:border-emerald-400/20`}>
            <div className="flex items-center justify-between">
              <p className="text-sm text-[#795E55]">Monthly income</p>
              <span className="rounded-xl bg-emerald-400/10 p-2 text-emerald-300">
                ↗
              </span>
            </div>
            <p className="mt-4 text-2xl font-black text-emerald-300">
              {money(monthlyIncome)}
            </p>
            <p className="mt-2 text-xs text-[#9A7C70]">This month</p>
          </div>

          <div className={`${card} p-5 transition hover:-translate-y-1 hover:border-rose-400/20`}>
            <div className="flex items-center justify-between">
              <p className="text-sm text-[#795E55]">Monthly expenses</p>
              <span className="rounded-xl bg-rose-400/10 p-2 text-rose-300">
                ↘
              </span>
            </div>
            <p className="mt-4 text-2xl font-black text-rose-300">
              {money(monthlyExpenses)}
            </p>
            <p className="mt-2 text-xs text-[#9A7C70]">This month</p>
          </div>

          <div className={`${card} p-5 transition hover:-translate-y-1 hover:border-[#8E2A2C]/20`}>
            <div className="flex items-center justify-between">
              <p className="text-sm text-[#795E55]">Savings rate</p>
              <span className="rounded-xl bg-[#8E2A2C]/10 p-2 text-[#8E2A2C]">
                ✦
              </span>
            </div>
            <p className="mt-4 text-2xl font-black text-[#8E2A2C]">
              {savingsRate.toFixed(1)}%
            </p>
            <p className="mt-2 text-xs text-[#9A7C70]">Based on all recorded activity</p>
          </div>
        </section>

        {/* Analytics */}
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-[#8E2A2C]">
              YOUR ANALYTICS
            </p>
            <h2 className="mt-1 text-2xl font-black">Money overview</h2>
          </div>
          <span className="rounded-full border border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.04] px-3 py-2 text-xs text-[#795E55]">
            Last 6 months
          </span>
        </div>

        <section className="mb-8 grid gap-6 lg:grid-cols-2">
          {/* Monthly chart */}
          <div className={`${card} p-5 sm:p-6`}>
            <h3 className="text-lg font-bold">Income vs expenses</h3>
            <p className="mt-1 text-xs text-[#795E55]">
              Track your money movement over time
            </p>

            <div className="mt-8 flex h-52 items-end justify-around gap-3 border-b border-[#2A0F0D]/15 pb-2">
              {lastSixMonths.map((month, index) => (
                <div
                  key={`${month.label}-${index}`}
                  className="flex h-full flex-1 items-end justify-center gap-1"
                >
                  <div
                    title={`Income: ${money(month.income)}`}
                    className="w-4 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-300 shadow-lg shadow-emerald-500/10 transition-all sm:w-7"
                    style={{
                      height: `${month.income > 0
                          ? Math.max(4, (month.income / maxMonthlyValue) * 100)
                          : 0
                        }%`,
                    }}
                  />
                  <div
                    title={`Expenses: ${money(month.expenses)}`}
                    className="w-4 rounded-t-md bg-gradient-to-t from-rose-600 to-rose-300 shadow-lg shadow-rose-500/10 transition-all sm:w-7"
                    style={{
                      height: `${month.expenses > 0
                          ? Math.max(4, (month.expenses / maxMonthlyValue) * 100)
                          : 0
                        }%`,
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="mt-3 flex justify-around gap-3">
              {lastSixMonths.map((month, index) => (
                <span
                  key={`${month.label}-${index}`}
                  className="flex-1 text-center text-xs text-[#795E55]"
                >
                  {month.label}
                </span>
              ))}
            </div>

            <div className="mt-6 flex justify-center gap-6">
              <span className="flex items-center gap-2 text-xs text-[#795E55]">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                Income
              </span>
              <span className="flex items-center gap-2 text-xs text-[#795E55]">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
                Expenses
              </span>
            </div>
          </div>

          {/* Category breakdown */}
          <div className={`${card} p-5 sm:p-6`}>
            <h3 className="text-lg font-bold">Spending breakdown</h3>
            <p className="mt-1 text-xs text-[#795E55]">
              Where your money goes
            </p>

            {categoryTotals.length === 0 ? (
              <div className="flex h-56 items-center justify-center text-center text-sm text-[#795E55]">
                No expenses yet.
                <br />
                Add a transaction to see your breakdown.
              </div>
            ) : (
              <div className="mt-7 space-y-5">
                {categoryTotals.map((item) => (
                  <div key={item.name}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-[#5E4038]">
                        {emojis[item.name]} {item.name}
                      </span>
                      <span className="text-sm font-bold text-[#2A0F0D]">
                        {money(item.amount)}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#8E2A2C] to-[#B66B60] shadow-lg shadow-[#8E2A2C]/10 transition-all duration-700"
                        style={{
                          width: `${(item.amount / maxCategory) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* AI insight */}
        <section className="relative mb-8 overflow-hidden rounded-3xl border border-[#8E2A2C]/20 bg-gradient-to-r from-[#F2E8DA] to-[#FFF9F1] p-6">
          <div className="pointer-events-none absolute -right-10 -top-20 h-52 w-52 rounded-full bg-[#8E2A2C]/20 blur-[70px]" />
          <div className="relative flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#8E2A2C]/15 text-2xl">
              💡
            </div>
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-[#8E2A2C]">
                MONEY MATE INSIGHT
              </p>
              <h3 className="mt-2 text-lg font-bold">
                A little money wisdom
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#5E4038]">
                {insights}
              </p>
              <p className="mt-3 text-xs text-[#795E55]">
                Based on your recorded transactions, not financial advice.
              </p>
            </div>
          </div>
        </section>

        {/* Forms */}
        <div className="mb-4">
          <p className="text-xs font-bold tracking-[0.2em] text-[#8E2A2C]">
            MONEY MANAGEMENT
          </p>
          <h2 className="mt-1 text-2xl font-black">Manage your money</h2>
        </div>

        <section className="mb-8 grid gap-6 lg:grid-cols-2">
          {/* Add transaction */}
          <div className={`${card} p-5 sm:p-6`}>
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#8E2A2C]/15 text-xl">
                ✨
              </div>
              <div>
                <h3 className="font-bold">Add transaction</h3>
                <p className="text-xs text-[#795E55]">
                  Record your money activity
                </p>
              </div>
            </div>

            <form onSubmit={addTransaction} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setType("expense")}
                  className={`rounded-xl border p-3 text-sm font-bold transition ${type === "expense"
                      ? "border-rose-400/30 bg-rose-400/10 text-rose-300"
                      : "border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.03] text-[#795E55] hover:bg-[#2A0F0D]/[0.06]"
                    }`}
                >
                  ↘ Expense
                </button>
                <button
                  type="button"
                  onClick={() => setType("income")}
                  className={`rounded-xl border p-3 text-sm font-bold transition ${type === "income"
                      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                      : "border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.03] text-[#795E55] hover:bg-[#2A0F0D]/[0.06]"
                    }`}
                >
                  ↗ Income
                </button>
              </div>

              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Transaction name"
                className={input}
                required
              />

              <input
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount in ₹"
                className={input}
                required
              />

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={input}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#FFF9F1]">
                    {emojis[cat]} {cat}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className={input}
                required
              />

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-gradient-to-r from-[#8E2A2C] to-[#2A0F0D] p-3 font-bold text-[#2A0F0D] shadow-lg shadow-[#2A0F0D]/10 transition hover:brightness-110 disabled:opacity-50"
              >
                {saving ? "Saving..." : "+ Add transaction"}
              </button>

              {message && (
                <p className="rounded-xl border border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.04] p-3 text-sm text-[#5E4038]">
                  {message}
                </p>
              )}
            </form>
          </div>

          {/* Receipt scanner */}
          <div className={`${card} p-5 sm:p-6`}>
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#8E2A2C]/[0.10] text-xl">
                🤖
              </div>
              <div>
                <h3 className="font-bold">AI receipt scanner</h3>
                <p className="text-xs text-[#795E55]">
                  Powered by Gemini
                </p>
              </div>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#8E2A2C]/25 bg-[#8E2A2C]/[0.05] p-7 text-center transition hover:border-[#8E2A2C]/50 hover:bg-[#8E2A2C]/10">
              <span className="text-4xl">📸</span>
              <span className="mt-3 text-sm font-bold text-[#8E2A2C]">
                Choose receipt image
              </span>
              <span className="mt-2 text-xs text-[#795E55]">
                JPG, PNG or WebP · Maximum 5 MB
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => selectReceipt(e.target.files?.[0])}
              />
            </label>

            {receiptPreview && (
              <div className="relative mt-4 rounded-2xl border border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.04] p-3">
                <img
                  src={receiptPreview}
                  alt="Receipt preview"
                  className="mx-auto max-h-44 rounded-xl object-contain"
                />
                <button
                  type="button"
                  onClick={clearReceipt}
                  className="mt-3 w-full rounded-lg border border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.04] p-2 text-xs font-semibold text-[#5E4038] hover:bg-[#2A0F0D]/[0.06]"
                >
                  Remove receipt
                </button>
              </div>
            )}

            <button
              onClick={scanReceipt}
              disabled={!receipt || scanning}
              className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#8E2A2C] to-[#2A0F0D] p-3 font-bold text-[#2A0F0D] shadow-lg shadow-[#2A0F0D]/10 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {scanning ? "✨ Scanning receipt..." : "✦ Scan with AI"}
            </button>

            {scanMessage && (
              <p className="mt-3 rounded-xl border border-[#2A0F0D]/15 bg-[#2A0F0D]/[0.04] p-3 text-sm text-[#5E4038]">
                {scanMessage}
              </p>
            )}

            <p className="mt-4 text-xs leading-5 text-[#9A7C70]">
              AI results may contain mistakes. Review the details in the
              transaction form before saving.
            </p>
          </div>
        </section>

        {/* Transactions */}
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A0F0D]/15 p-5 sm:p-6">
            <div>
              <p className="text-xs font-bold tracking-[0.15em] text-[#8E2A2C]">
                YOUR ACTIVITY
              </p>
              <h2 className="mt-1 text-xl font-black">
                Recent transactions
              </h2>
            </div>

            <span className="rounded-full border border-[#8E2A2C]/20 bg-[#8E2A2C]/10 px-3 py-1.5 text-xs font-semibold text-[#8E2A2C]">
              {transactions.length} total
            </span>
          </div>

          {transactions.length === 0 ? (
            <div className="p-12 text-center">
              <div className="text-4xl">🪙</div>
              <p className="mt-3 font-semibold text-[#5E4038]">
                No transactions yet
              </p>
              <p className="mt-1 text-sm text-[#9A7C70]">
                Your money activity will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {transactions.slice(0, 20).map((transaction) => (
                <div
                  key={transaction.id}
                  className="flex items-center justify-between gap-3 p-4 transition hover:bg-[#2A0F0D]/[0.03] sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#2A0F0D]/10 bg-[#2A0F0D]/[0.04] text-xl">
                      {emojis[transaction.category] || "✨"}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#2A0F0D]">
                        {transaction.name}
                      </p>
                      <p className="mt-1 text-xs text-[#795E55]">
                        {transaction.category} · {transaction.transaction_date}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 sm:gap-4">
                    <span
                      className={`text-sm font-black sm:text-base ${transaction.type === "income"
                          ? "text-emerald-300"
                          : "text-rose-300"
                        }`}
                    >
                      {transaction.type === "income" ? "+" : "-"}
                      {money(Number(transaction.amount))}
                    </span>

                    <button
                      onClick={() => deleteTransaction(transaction.id)}
                      title="Delete transaction"
                      aria-label={`Delete ${transaction.name}`}
                      className="rounded-lg border border-transparent px-2 py-2 text-[#9A7C70] transition hover:border-rose-400/20 hover:bg-rose-400/10 hover:text-rose-300"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="py-10 text-center">
          <p className="text-sm font-bold text-[#795E55]">
            Money<span className="text-[#8E2A2C]">Mate</span> 💚
          </p>
          <p className="mt-2 text-xs text-[#9A7C70]">
            Made for your financial future.
          </p>
        </footer>
      </div>
    </main>
  );
}
