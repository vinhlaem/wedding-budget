"use client";

import { useBudgetStore } from "../store/budgetStore";
import { useState } from "react";
import { formatCurrency, formatNumber, parseInputNumber } from "../utils/format";
import { Wallet, CreditCard, PiggyBank, TrendingUp, Plus } from "lucide-react";

export default function SummaryCards() {
  const items = useBudgetStore((s) => s.items);
  const activeTab = useBudgetStore((s) => s.activeTab);
  const funds = useBudgetStore((s) => s.funds);
  const addFunds = useBudgetStore((s) => s.addFunds);
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const tabItems = items.filter((i) => i.category === activeTab);

  const totalEstimated = tabItems.reduce((sum, i) => sum + i.estimatedCost, 0);
  const totalDeposit = tabItems.reduce((sum, i) => sum + i.depositPaid, 0);
  const totalRemaining = totalEstimated - totalDeposit;
  const completedCount = tabItems.filter((i) => i.status === "hoan-thanh").length;
  const completionPct =
    tabItems.length > 0 ? Math.round((completedCount / tabItems.length) * 100) : 0;

  const cards = [
    {
      label: "T\u1ed5ng ng\u00e2n s\u00e1ch",
      value: formatCurrency(totalEstimated),
      icon: Wallet,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-500",
      valueColor: "text-blue-600",
      border: "border-blue-100",
      action: false,
    },
    {
      label: "T\u1ed5ng \u0111\u00e3 c\u1ecdc",
      value: formatCurrency(totalDeposit),
      icon: CreditCard,
      iconBg: "bg-rose-50",
      iconColor: "text-rose-500",
      valueColor: "text-rose-600",
      border: "border-rose-100",
      action: false,
    },
    {
      label: "T\u1ed5ng c\u00f2n l\u1ea1i",
      value: formatCurrency(totalRemaining),
      icon: PiggyBank,
      iconBg: "bg-amber-50",
      iconColor: "text-amber-500",
      valueColor: "text-amber-600",
      border: "border-amber-100",
      action: false,
    },
    {
      label: "S\u1ed1 ti\u1ec1n hi\u1ec7n c\u00f3",
      value: funds[activeTab] == null ? "Ch\u01b0a thi\u1ebft l\u1eadp" : formatCurrency(funds[activeTab] ?? 0),
      icon: Wallet,
      iconBg: "bg-violet-50",
      iconColor: "text-violet-500",
      valueColor: (funds[activeTab] ?? 0) < 0 ? "text-red-600" : "text-violet-600",
      border: "border-violet-100",
      action: true,
    },
    {
      label: "Ho\u00e0n th\u00e0nh",
      value: `${completionPct}%`,
      icon: TrendingUp,
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-500",
      valueColor: "text-emerald-600",
      border: "border-emerald-100",
      action: false,
      sub: `${completedCount} / ${tabItems.length} hạng mục`,
      progress: completionPct,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {cards.map((card, i) => (
        <div
          key={card.label}
          className={`animate-fade-in bg-white rounded-2xl border ${card.border} p-5 shadow-sm hover:shadow-md transition-all duration-200`}
          style={{ animationDelay: `${i * 60}ms` }}
        >
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-1">
                {card.label}
              </p>
              <p
                className={`text-2xl font-bold ${card.valueColor} leading-tight`}
              >
                {card.value}
              </p>
              {card.sub && (
                <p className="text-xs text-zinc-400 mt-1">{card.sub}</p>
              )}
            </div>
            <div
              className={`w-10 h-10 rounded-xl ${card.iconBg} flex items-center justify-center shrink-0`}
            >
              <card.icon size={19} className={card.iconColor} />
            </div>
          </div>
          {card.progress !== undefined && (
            <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full progress-bar-fill"
                style={{ width: `${card.progress}%` }}
              />
            </div>
          )}
          {card.action && (
            <button
              onClick={() => { setAdding(true); setAmount(""); }}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"
            >
              <Plus size={13} /> Thêm tiền
            </button>
          )}
        </div>
      ))}
      {adding && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setAdding(false)}><div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}><h2 className="mb-3 font-semibold text-zinc-900">Thêm vào số tiền hiện có</h2><input autoFocus type="text" inputMode="numeric" value={amount} onChange={(e) => { const parsed = parseInputNumber(e.target.value); setAmount(parsed > 0 ? formatNumber(parsed) : ""); }} onKeyDown={(e) => { const parsed = parseInputNumber(amount); if (e.key === "Enter" && parsed > 0) { void addFunds(activeTab, parsed); setAdding(false); } }} placeholder="Số tiền" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 outline-none focus:border-violet-400"/><div className="mt-4 flex justify-end gap-2"><button onClick={() => setAdding(false)} className="rounded-lg px-3 py-2 text-sm text-zinc-500">Hủy</button><button disabled={!parseInputNumber(amount)} onClick={async () => { await addFunds(activeTab, parseInputNumber(amount)); setAdding(false); }} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Thêm</button></div></div></div>}
    </div>
  );
}
