/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { OrnamentDetailModal } from "@/components/OrnamentDetailModal";
import {
  DEFAULT_EVENT_SETTINGS,
  getOrnamentMeta,
  type EventSettings,
  type EventStatus,
  type OrnamentRecord,
} from "@/lib/types";

export default function AdminPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [configured, setConfigured] = useState(true);
  const [settings, setSettings] = useState<EventSettings>(
    DEFAULT_EVENT_SETTINGS
  );
  const [titleDraft, setTitleDraft] = useState(
    DEFAULT_EVENT_SETTINGS.event_title
  );
  const [endedMsgDraft, setEndedMsgDraft] = useState(
    DEFAULT_EVENT_SETTINGS.ended_message
  );
  const [ornaments, setOrnaments] = useState<OrnamentRecord[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [resetConfirmText, setResetConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);

  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<OrnamentRecord | null>(
    null
  );

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setConfigured(Boolean(data.configured));
      if (data.settings) {
        setSettings(data.settings);
        setTitleDraft(data.settings.event_title);
        setEndedMsgDraft(data.settings.ended_message);
      }
      if (Array.isArray(data.ornaments)) {
        setOrnaments(data.ornaments);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    async function check() {
      try {
        const res = await fetch("/api/admin/auth", { cache: "no-store" });
        const data = await res.json();
        if (data.authenticated) {
          setAuthenticated(true);
          await loadOverview();
        }
      } finally {
        setCheckingAuth(false);
      }
    }
    check();
  }, [loadOverview]);

  // Generate high-res QR code poster whenever title or page origin is available
  useEffect(() => {
    if (!authenticated || typeof window === "undefined") return;
    const siteUrl = window.location.origin;
    QRCode.toDataURL(siteUrl, {
      width: 600,
      margin: 2,
      color: { dark: "#064e3b", light: "#ffffff" },
    })
      .then((url) => setQrPreviewUrl(url))
      .catch(() => {});
  }, [authenticated, settings.event_title]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: pinInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || "密碼錯誤");
      return;
    }
    setAuthenticated(true);
    setPinInput("");
    await loadOverview();
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
  }

  async function updateStatus(status: EventStatus) {
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          event_title: titleDraft,
          ended_message: endedMsgDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "更新失敗");
        return;
      }
      setSettings(data.settings);
      showToast(
        status === "ended"
          ? "🔒 已切換為「活動已結束」！全站鎖定僅能瀏覽聖誕樹與祝福。"
          : "🟢 已恢復為「活動進行中」！開放拍貼與掛吊飾。"
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function toggleGiftVoucher(enable: boolean) {
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enable_gift_voucher: enable,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "更新失敗");
        return;
      }
      setSettings(data.settings);
      showToast(
        enable
          ? "🎁 已開啟「小禮物兌換券」！打卡完成後會顯示核銷畫面。"
          : "✨ 已關閉「小禮物兌換券」，打卡完成後將直接呈現拍立得與聖誕樹。"
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function saveTexts() {
    await updateStatus(settings.status);
    showToast("✅ 活動標題與結語已儲存！");
  }

  async function toggleVisible(orn: OrnamentRecord) {
    const res = await fetch(`/api/admin/ornaments/${orn.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_visible: !orn.is_visible }),
    });
    if (res.ok) {
      const data = await res.json();
      setOrnaments((prev) =>
        prev.map((o) => (o.id === orn.id ? data.ornament : o))
      );
      showToast(
        data.ornament.is_visible ? "✨ 已恢復顯示在聖誕樹" : "👁️ 已隱藏該吊飾"
      );
    }
  }

  async function markRedeemed(orn: OrnamentRecord) {
    const res = await fetch(`/api/admin/ornaments/${orn.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_redeemed: !orn.is_redeemed }),
    });
    if (res.ok) {
      const data = await res.json();
      setOrnaments((prev) =>
        prev.map((o) => (o.id === orn.id ? data.ornament : o))
      );
    }
  }

  async function deleteOrnament(orn: OrnamentRecord) {
    if (
      !window.confirm(
        `確定要永久刪除「#${orn.serial_number} ${orn.nickname}」的吊飾與照片嗎？此動作無法復原。`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/ornaments/${orn.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setOrnaments((prev) => prev.filter((o) => o.id !== orn.id));
      showToast("🗑️ 已永久刪除該吊飾與圖片");
    }
  }

  async function handleResetAll() {
    if (resetConfirmText.trim() !== "歸零") {
      showToast("請先在欄位中輸入「歸零」兩字");
      return;
    }
    setResetting(true);
    try {
      const res = await fetch("/api/admin/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmText: resetConfirmText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "歸零失敗");
        return;
      }
      setOrnaments([]);
      setResetConfirmText("");
      showToast("🧹 彩排資料已全部清空！正式活動將從第 #1 位平安天使起算。");
    } finally {
      setResetting(false);
    }
  }

  function downloadPrintablePoster() {
    if (!qrPreviewUrl) return;
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1180;
    const g = canvas.getContext("2d");
    if (!g) return;

    // Festive dark emerald poster background
    const bg = g.createLinearGradient(0, 0, 0, 1180);
    bg.addColorStop(0, "#064e3b");
    bg.addColorStop(1, "#0f172a");
    g.fillStyle = bg;
    g.fillRect(0, 0, 900, 1180);

    // Gold border
    g.strokeStyle = "#fde047";
    g.lineWidth = 10;
    g.strokeRect(32, 32, 836, 1116);

    // Title
    g.textAlign = "center";
    g.fillStyle = "#fde047";
    g.font = "bold 36px sans-serif";
    g.fillText("🎄 頌主堂聖誕互動牆 🎄", 450, 120);

    g.fillStyle = "#ffffff";
    g.font = "bold 56px sans-serif";
    g.fillText(settings.event_title, 450, 200);

    g.fillStyle = "#d1fae5";
    g.font = "bold 30px sans-serif";
    g.fillText("掃描 QR Code 製作拍立得・一起點亮聖誕樹！", 450, 265);

    // White card behind QR
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.roundRect(170, 320, 560, 560, 36);
    g.fill();

    const img = new Image();
    img.onload = () => {
      g.drawImage(img, 200, 350, 500, 500);
      g.fillStyle = "#fef08a";
      g.font = "bold 34px sans-serif";
      g.fillText(
        settings.enable_gift_voucher
          ? "🎁 完成打卡即可向現場同工領取聖誕小禮物 🎁"
          : "✨ 以馬內利・歡迎掃碼留下你的聖誕祝福與拍立得 ✨",
        450,
        965
      );
      g.fillStyle = "#cbd5e1";
      g.font = "24px sans-serif";
      g.fillText(
        "建議使用手機內建相機掃描開啟（免下載 APP・免註冊）",
        450,
        1030
      );
      g.fillStyle = "#94a3b8";
      g.font = "22px monospace";
      g.fillText(window.location.origin, 450, 1085);

      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `${settings.event_title}_立牌QRCODE.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    img.src = qrPreviewUrl;
  }

  if (checkingAuth) {
    return (
      <main className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        載入同工管理後台...
      </main>
    );
  }

  // ==================== LOGIN SCREEN ====================
  if (!authenticated) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 bg-slate-100">
        <form
          onSubmit={handleLogin}
          className="bg-white border border-slate-200 rounded-3xl p-6 max-w-sm w-full shadow-xl space-y-4"
        >
          <div className="text-center space-y-1">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-extrabold text-slate-900">
              同工簡易管理後台
            </h1>
            <p className="text-xs text-slate-500">
              請輸入同工密碼（未自訂時預設為 <code className="font-mono font-bold">2026</code>）
            </p>
          </div>

          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="輸入同工密碼..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-center text-base font-bold tracking-widest"
            autoFocus
          />

          {authError && (
            <div className="text-xs text-red-600 font-semibold text-center">
              {authError}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow cursor-pointer"
          >
            進入管理後台
          </button>

          <div className="text-center pt-1">
            <Link
              href="/tree"
              className="text-xs text-slate-500 hover:underline"
            >
              ← 返回現場聖誕樹
            </Link>
          </div>
        </form>
      </main>
    );
  }

  // ==================== DASHBOARD ====================
  const visibleCount = ornaments.filter((o) => o.is_visible).length;
  const cardCount = ornaments.filter((o) => o.is_visible && o.photo_url).length;
  const redeemedCount = ornaments.filter((o) => o.is_redeemed).length;
  const isActive = settings.status === "active";

  return (
    <main className="max-w-4xl mx-auto px-3 sm:px-5 py-5 pb-12 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">
            🔐 同工簡易管理後台
          </h1>
          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
            <span
              className={`font-bold ${
                isActive ? "text-emerald-600" : "text-amber-600"
              }`}
            >
              {isActive ? "🟢 活動進行中" : "🔒 活動已結束（回憶模式）"}
            </span>
            <span>·</span>
            <Link href="/" className="underline hover:text-slate-800">
              手機玩家頁
            </Link>
            <span>·</span>
            <Link href="/tree" className="underline hover:text-slate-800">
              現場聖誕樹大螢幕
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            重新整理
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-600 text-xs font-bold text-slate-600 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            登出
          </button>
        </div>
      </div>

      {!configured && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-900 space-y-1">
          <div className="font-bold text-sm">
            ⚠️ 尚未設定 Neon 資料庫連線（DATABASE_URL）
          </div>
          <p>
            請參考專案根目錄的 <code className="font-mono font-bold">SETUP_GUIDE.md</code>，在 Vercel 填入 Neon 的{" "}
            <code className="font-mono font-bold">DATABASE_URL</code> 後重新部署即可開始使用！
          </p>
        </div>
      )}

      {/* Master Status Switcher */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="font-bold text-sm text-slate-900">
          🔴 活動開關控制台（切換「已結束」立即鎖定前後端）
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={savingSettings || !configured}
            onClick={() => updateStatus("active")}
            className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
              isActive
                ? "border-emerald-600 bg-emerald-50"
                : "border-slate-200 bg-slate-50 opacity-75 hover:opacity-100"
            }`}
          >
            <div className="font-extrabold text-sm text-emerald-900">
              🟢 活動進行中
            </div>
            <div className="text-xs text-slate-600 mt-1">
              開放手機拍照／角色卡／塗鴉、掛吊飾點亮聖誕樹，以及平板同工代操按鈕。
            </div>
          </button>

          <button
            type="button"
            disabled={savingSettings || !configured}
            onClick={() => updateStatus("ended")}
            className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
              !isActive
                ? "border-amber-500 bg-amber-50"
                : "border-slate-200 bg-slate-50 opacity-75 hover:opacity-100"
            }`}
          >
            <div className="font-extrabold text-sm text-amber-900">
              🔒 活動已結束（純看樹回憶模式）
            </div>
            <div className="text-xs text-slate-600 mt-1">
              隱藏所有拍照與掛吊飾入口、後端同步拒絕新寫入；大家只能欣賞聖誕樹並點吊飾看拍立得與祝福。
            </div>
          </button>
        </div>

        {/* Gift Voucher Feature Switch */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <span>🎁 聖誕小禮物兌換券功能</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  settings.enable_gift_voucher
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {settings.enable_gift_voucher ? "已開啟" : "目前關閉（預設）"}
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {settings.enable_gift_voucher
                ? "完成打卡會顯示「聖誕小禮物兌換券」，可由現場同工點擊核銷；立牌海報也會自動加上領禮物字樣。"
                : "目前為純拍立得＋點亮聖誕樹互動牆，不顯示兌換券；若活動當天要發放小禮物，隨時點右側即可手動開啟！"}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={savingSettings || !configured}
              onClick={() => toggleGiftVoucher(false)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                !settings.enable_gift_voucher
                  ? "bg-slate-800 text-white border-slate-800"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              關閉兌換券
            </button>
            <button
              type="button"
              disabled={savingSettings || !configured}
              onClick={() => toggleGiftVoucher(true)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                settings.enable_gift_voucher
                  ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                  : "bg-white text-amber-700 border-amber-300 hover:bg-amber-50"
              }`}
            >
              🎁 開啟兌換券
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">
              活動名稱（顯示於相框與樹頂）
            </label>
            <input
              type="text"
              maxLength={40}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">
              活動結束後的感謝結語
            </label>
            <input
              type="text"
              maxLength={140}
              value={endedMsgDraft}
              onChange={(e) => setEndedMsgDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={savingSettings || !configured}
          onClick={saveTexts}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          儲存標題與結語
        </button>
      </section>

      {/* KPIs + Printable Standee QR Code */}
      <div className="grid md:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="font-bold text-sm text-slate-900">📊 即時現場數據</div>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-2xl font-extrabold text-emerald-700">
                {visibleCount}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">顯示中吊飾</div>
            </div>
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-center">
              <div className="text-2xl font-extrabold text-red-700">
                {cardCount}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">拍立得卡片</div>
            </div>
            <div
              className={`p-3 rounded-xl border text-center ${
                settings.enable_gift_voucher
                  ? "bg-amber-50 border-amber-200"
                  : "bg-slate-50 border-slate-200 opacity-70"
              }`}
            >
              <div
                className={`text-2xl font-extrabold ${
                  settings.enable_gift_voucher
                    ? "text-amber-700"
                    : "text-slate-500"
                }`}
              >
                {redeemedCount}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {settings.enable_gift_voucher ? "已核銷禮物" : "核銷(未啟用)"}
              </div>
            </div>
          </div>

          {/* Rehearsal Reset Box */}
          <div className="pt-2 border-t border-slate-200 space-y-2">
            <div className="text-xs font-bold text-red-700">
              🧹 彩排一鍵歸零（清空所有測試吊飾與圖片，序號重從 #1 起算）
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="輸入「歸零」兩字確認"
                className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <button
                type="button"
                disabled={resetting || !configured}
                onClick={handleResetAll}
                className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {resetting ? "清空中..." : "確認歸零"}
              </button>
            </div>
          </div>
        </section>

        {/* Printable QR Poster */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-4">
          {qrPreviewUrl ? (
            <img
              src={qrPreviewUrl}
              alt="活動 QR Code"
              className="w-28 h-28 rounded-xl border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-28 h-28 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
              <QrCode className="w-10 h-10 text-slate-400" />
            </div>
          )}
          <div className="space-y-2 min-w-0">
            <div className="font-bold text-sm text-slate-900">
              🏁 教會現場立牌 QR Code
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              自動對應目前正式網址與兌換券設定，點下方即可下載高畫質海報 PNG，直接輸出立牌或投影片！
            </p>
            <button
              type="button"
              onClick={downloadPrintablePoster}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              下載立牌海報 PNG
            </button>
          </div>
        </section>
      </div>

      {/* Ornament Moderation List */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm text-slate-900">
            🖼️ 吊飾與拍立得審核清單（共 {ornaments.length} 筆）
          </h2>
          <span className="text-xs text-slate-500">點擊縮圖可放大檢視</span>
        </div>

        {ornaments.length === 0 ? (
          <div className="text-center text-xs text-slate-500 py-8">
            目前還沒有任何吊飾紀錄。
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {ornaments.map((o) => {
              const meta = getOrnamentMeta(o.ornament_type);
              return (
                <div
                  key={o.id}
                  className={`p-3 rounded-xl border flex items-start gap-3 transition ${
                    o.is_visible
                      ? "bg-slate-50 border-slate-200"
                      : "bg-slate-100 border-dashed border-slate-300 opacity-60"
                  }`}
                >
                  {o.photo_url ? (
                    <img
                      src={o.photo_url}
                      alt={o.nickname}
                      onClick={() => setSelectedDetail(o)}
                      className="w-14 h-16 object-cover rounded-lg border border-slate-200 cursor-pointer shrink-0 bg-white"
                    />
                  ) : (
                    <div
                      onClick={() => setSelectedDetail(o)}
                      className="w-14 h-16 rounded-lg flex items-center justify-center text-2xl cursor-pointer shrink-0"
                      style={{ backgroundColor: meta.bg }}
                    >
                      {meta.emoji}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <div className="text-xs font-extrabold text-slate-900 truncate">
                        #{o.serial_number} {o.nickname}
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {new Date(o.created_at).toLocaleTimeString("zh-TW", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 line-clamp-2">
                      {o.wish_text}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => toggleVisible(o)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        {o.is_visible ? (
                          <>
                            <EyeOff className="w-3 h-3" /> 隱藏
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" /> 恢復顯示
                          </>
                        )}
                      </button>

                      {settings.enable_gift_voucher && (
                        <button
                          type="button"
                          onClick={() => markRedeemed(o)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            o.is_redeemed
                              ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                              : "bg-white border-slate-200 text-slate-600"
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {o.is_redeemed ? "已核銷" : "未核銷"}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => deleteOrnament(o)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        刪除
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <OrnamentDetailModal
        ornament={selectedDetail}
        eventTitle={settings.event_title}
        onClose={() => setSelectedDetail(null)}
      />

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold max-w-[90vw]">
          {toast}
        </div>
      )}
    </main>
  );
}
