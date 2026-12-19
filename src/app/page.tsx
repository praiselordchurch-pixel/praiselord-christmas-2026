/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Download, Gift, Sparkles } from "lucide-react";
import { ChristmasTreeStage } from "@/components/ChristmasTreeStage";
import { LineBrowserBanner } from "@/components/LineBrowserBanner";
import { OrnamentDetailModal } from "@/components/OrnamentDetailModal";
import {
  PolaroidStudio,
  type PolaroidResult,
} from "@/components/PolaroidStudio";
import { playDingDong } from "@/lib/sound";
import {
  DEFAULT_EVENT_SETTINGS,
  ORNAMENT_TYPES,
  PRESET_WISHES,
  getOrnamentMeta,
  type EventSettings,
  type OrnamentRecord,
  type OrnamentType,
} from "@/lib/types";

export default function MobileHomePage() {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [settings, setSettings] = useState<EventSettings>(
    DEFAULT_EVENT_SETTINGS
  );
  const [ornaments, setOrnaments] = useState<OrnamentRecord[]>([]);
  const [ornamentCount, setOrnamentCount] = useState(0);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [polaroid, setPolaroid] = useState<PolaroidResult | null>(null);
  const [ornamentType, setOrnamentType] = useState<OrnamentType>("star");
  const [nickname, setNickname] = useState("");
  const [wishText, setWishText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [canFallbackTextOnly, setCanFallbackTextOnly] = useState(false);

  const [createdOrnament, setCreatedOrnament] = useState<OrnamentRecord | null>(
    null
  );
  const [redeeming, setRedeeming] = useState(false);
  const [redeemed, setRedeemed] = useState(false);

  const [selectedDetail, setSelectedDetail] = useState<OrnamentRecord | null>(
    null
  );

  const lastListSigRef = useRef<string>("");
  const lastSettingsSigRef = useRef<string>("");
  const fullLoadedForEndedRef = useRef<boolean>(false);

  const fetchFullEvent = useCallback(async () => {
    try {
      const res = await fetch("/api/event");
      if (!res.ok) return;
      const data = await res.json();
      setConfigured(Boolean(data.configured));
      if (data.settings) {
        const nextSettingsSig = `${data.settings.status}|${data.settings.event_title}|${data.settings.ended_message}|${data.settings.enable_gift_voucher ? 1 : 0}`;
        if (nextSettingsSig !== lastSettingsSigRef.current) {
          lastSettingsSigRef.current = nextSettingsSig;
          setSettings(data.settings);
        }
      }
      if (Array.isArray(data.ornaments)) {
        const list: OrnamentRecord[] = data.ornaments;
        setOrnamentCount(list.length);
        const nextListSig = list
          .map((o) => `${o.id}:${o.is_redeemed ? 1 : 0}`)
          .join("|");
        if (nextListSig !== lastListSigRef.current) {
          lastListSigRef.current = nextListSig;
          setOrnaments(list);
        }
        fullLoadedForEndedRef.current = true;
      }
    } catch {
      // 忽略背景同步短暫錯誤
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchEventState = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      // 100+ 併發抗壓設計：活動進行中時，手機端只需查極簡狀態（< 250 bytes，省 99% 流量！）
      const res = await fetch("/api/event?lite=1");
      if (!res.ok) return;
      const data = await res.json();
      setConfigured(Boolean(data.configured));
      if (typeof data.ornamentCount === "number") {
        setOrnamentCount(data.ornamentCount);
      }
      if (data.settings) {
        const nextSettingsSig = `${data.settings.status}|${data.settings.event_title}|${data.settings.ended_message}|${data.settings.enable_gift_voucher ? 1 : 0}`;
        if (nextSettingsSig !== lastSettingsSigRef.current) {
          lastSettingsSigRef.current = nextSettingsSig;
          setSettings(data.settings);
        }
        // 若後台已切為「活動結束」，立即載入完整聖誕回憶樹資料
        if (data.settings.status === "ended") {
          if (!fullLoadedForEndedRef.current) {
            await fetchFullEvent();
            return;
          }
        } else {
          fullLoadedForEndedRef.current = false;
        }
      }
    } catch {
      // 忽略背景同步短暫錯誤
    } finally {
      setLoading(false);
    }
  }, [fetchFullEvent]);

  useEffect(() => {
    const initial = setTimeout(() => {
      void fetchEventState();
    }, 0);
    const timer = setInterval(() => {
      void fetchEventState();
    }, 10000);
    const onVisible = () => {
      if (!document.hidden) {
        void fetchEventState();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchEventState]);

  async function handleHangSubmit(forceTextOnly = false) {
    setSubmitting(true);
    setSubmitError(null);
    setCanFallbackTextOnly(false);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const includeImage =
        !forceTextOnly && Boolean(polaroid && !polaroid.skipped && polaroid.publicImageDataUrl);

      const res = await fetch("/api/ornaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ornamentType,
          nickname: nickname.trim() || "平安天使",
          wishText: wishText.trim() || PRESET_WISHES[0],
          cardType: includeImage && polaroid ? polaroid.cardType : "blessing",
          source: "mobile",
          imageDataUrl: includeImage && polaroid ? polaroid.publicImageDataUrl : null,
        }),
      });

      const data = await res.json();

      if (res.status === 403 && data.status === "ended") {
        setSettings((prev) => ({ ...prev, status: "ended" }));
        void fetchFullEvent();
        return;
      }

      if (!res.ok) {
        setSubmitError(data.error || "送出失敗，請再試一次。");
        if (includeImage) setCanFallbackTextOnly(true);
        return;
      }

      playDingDong();
      setCreatedOrnament(data.ornament);
      setOrnamentCount((c) => c + 1);
      setRedeemed(false);
      setStep(3);
      void fetchEventState();
    } catch {
      setSubmitError("現場網路似乎有點擁擠，照片上傳超時。");
      if (polaroid && !polaroid.skipped) {
        setCanFallbackTextOnly(true);
      }
    } finally {
      clearTimeout(timeoutId);
      setSubmitting(false);
    }
  }

  async function handleRedeem() {
    if (!createdOrnament || redeemed || redeeming) return;
    setRedeeming(true);
    try {
      const res = await fetch(`/api/ornaments/${createdOrnament.id}/redeem`, {
        method: "POST",
      });
      if (res.ok) {
        setRedeemed(true);
      }
    } finally {
      setRedeeming(false);
    }
  }

  function downloadPersonalPolaroid() {
    if (!polaroid?.personalDownloadUrl) return;
    const a = document.createElement("a");
    a.href = polaroid.personalDownloadUrl;
    a.download = `${settings.event_title}_拍立得.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function resetForNextChild() {
    setPolaroid(null);
    setNickname("");
    setWishText("");
    setCreatedOrnament(null);
    setRedeemed(false);
    setSubmitError(null);
    setCanFallbackTextOnly(false);
    setStep(1);
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-emerald-950 text-amber-100">
        <div className="text-center space-y-2">
          <div className="text-5xl animate-bounce">🎄</div>
          <div className="text-sm font-bold">正在點亮頌主堂聖誕樹...</div>
        </div>
      </main>
    );
  }

  // ==================== READ-ONLY ARCHIVE MODE (ENDED) ====================
  if (settings.status === "ended") {
    return (
      <main className="max-w-7xl mx-auto px-2 sm:px-3 py-2.5 pb-10 space-y-4">
        <ChristmasTreeStage
          settings={settings}
          ornaments={ornaments}
          paused={Boolean(selectedDetail)}
          onSelectOrnament={(o) => setSelectedDetail(o)}
          showKioskControls={false}
        />

        <footer className="text-center pt-2 pb-4 text-xs text-slate-400">
          <Link href="/admin" className="hover:text-slate-600 underline">
            同工管理入口
          </Link>
        </footer>

        <OrnamentDetailModal
          ornament={selectedDetail}
          eventTitle={settings.event_title}
          onClose={() => setSelectedDetail(null)}
        />
      </main>
    );
  }

  // ==================== ACTIVE MOBILE PLAYER FLOW ====================
  return (
    <main className="max-w-md mx-auto px-3 py-4 pb-10 space-y-4">
      <LineBrowserBanner />

      {!configured && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900">
          <div className="font-bold">⚠️ 尚未連接 Neon 資料庫</div>
          <p className="mt-0.5">
            請先在 Vercel 環境變數設定 <code className="font-mono">DATABASE_URL</code>（詳見專案內的{" "}
            <code className="font-mono">SETUP_GUIDE.md</code>），設定好即可正常上傳掛飾！
          </p>
        </div>
      )}

      {/* Festive Hero Card */}
      <header className="rounded-2xl p-4 bg-gradient-to-br from-red-700 via-red-800 to-emerald-900 text-white shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-amber-200 font-semibold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              頌主堂聖誕互動牆
            </div>
            <h1 className="text-lg font-extrabold leading-snug">
              {settings.event_title}
            </h1>
          </div>
          <Link
            href="/tree"
            className="shrink-0 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white border border-white/25 transition"
          >
            🎄 看聖誕樹 ({ornamentCount})
          </Link>
        </div>

        {/* 3-Step Indicator */}
        <div className="grid grid-cols-3 gap-1.5 mt-3 text-xs">
          {[
            { n: 1, label: "1. 做卡片(可選)" },
            { n: 2, label: "2. 掛吊飾" },
            {
              n: 3,
              label: settings.enable_gift_voucher ? "3. 領小禮" : "3. 點亮完成",
            },
          ].map((item) => (
            <div
              key={item.n}
              className={`rounded-lg px-2 py-1 text-center transition ${
                step === item.n
                  ? "font-bold bg-white text-red-800 shadow-sm"
                  : "font-medium bg-white/15 text-white/85"
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>
      </header>

      {/* STEP 1: Polaroid Studio (Optional) */}
      {step === 1 && (
        <PolaroidStudio
          eventTitle={settings.event_title}
          onNext={(result) => {
            setPolaroid(result);
            setSubmitError(null);
            setCanFallbackTextOnly(false);
            setStep(2);
          }}
        />
      )}

      {/* STEP 2: Pick Ornament & Write Blessing */}
      {step === 2 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base text-slate-900">
              Step 2｜掛上頌主堂聖誕樹
            </h2>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs text-slate-500 hover:underline cursor-pointer"
            >
              ← 返回拍立得
            </button>
          </div>

          {/* Card Summary */}
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            {polaroid && !polaroid.skipped && polaroid.publicImageDataUrl ? (
              <img
                src={polaroid.publicImageDataUrl}
                alt="拍立得預覽"
                className="w-12 h-15 object-cover rounded-lg border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center text-2xl shrink-0">
                💌
              </div>
            )}
            <div className="min-w-0 flex-1 text-xs">
              <div className="font-bold text-slate-800">
                {polaroid?.skipped
                  ? "10 秒極速純祝福模式（免拍照）"
                  : polaroid?.privacyFallbackUsed
                    ? "🔒 安心隱私模式已啟用"
                    : "已準備好專屬聖誕拍立得！"}
              </div>
              <div className="text-slate-500 mt-0.5">
                {polaroid?.skipped
                  ? settings.enable_gift_voucher
                    ? "點開樹上吊飾會顯示溫馨聖誕祝福小卡，一樣能領取小禮物！"
                    : "點開樹上吊飾會顯示你的溫暖聖誕祝福小卡，一起點亮聖誕樹！"
                  : polaroid?.privacyFallbackUsed
                    ? "樹上將掛出這張可愛角色卡，真人拍立得僅供自己手機下載！"
                    : "掛上聖誕樹後，點開吊飾就能欣賞這張拍立得與祝福語。"}
              </div>
            </div>
          </div>

          {/* Ornament Selector */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">
              1. 挑一顆喜歡的聖誕吊飾
            </div>
            <div className="grid grid-cols-5 gap-2">
              {ORNAMENT_TYPES.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setOrnamentType(o.id)}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                    ornamentType === o.id
                      ? "border-emerald-600 bg-emerald-50 scale-105"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="text-2xl">{o.emoji}</div>
                  <div className="text-[11px] font-semibold mt-0.5">
                    {o.label}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Nickname */}
          <div className="space-y-1.5">
            <label
              htmlFor="nicknameInput"
              className="text-xs font-bold text-slate-700 block"
            >
              2. 你的暱稱（選填，可寫英文名或小名）
            </label>
            <input
              id="nicknameInput"
              type="text"
              maxLength={14}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="例如：恩典、喜樂小組 小明（留空為平安天使）"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            />
          </div>

          {/* Wish + Quick Chips */}
          <div className="space-y-2">
            <label
              htmlFor="wishInput"
              className="text-xs font-bold text-slate-700 block"
            >
              3. 寫一句聖誕祝福或感恩禱告（可直接點按鈕！）
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_WISHES.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWishText(w)}
                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 hover:border-emerald-400 border border-slate-200 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  {w}
                </button>
              ))}
            </div>
            <textarea
              id="wishInput"
              rows={2}
              maxLength={60}
              value={wishText}
              onChange={(e) => setWishText(e.target.value)}
              placeholder="點上方現成祝福語，或自己寫下祝福與禱告..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm resize-none"
            />
          </div>

          {submitError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
              <div className="font-bold">{submitError}</div>
              {canFallbackTextOnly && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleHangSubmit(true)}
                  className="w-full py-2 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                >
                  {settings.enable_gift_voucher
                    ? "💌 先改用「純祝福吊飾」快速上樹領禮物（不卡隊伍）"
                    : "💌 先改用「純祝福吊飾」快速點亮聖誕樹"}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleHangSubmit(false)}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-emerald-600 hover:opacity-95 disabled:opacity-60 text-white text-sm font-bold shadow-md transition cursor-pointer"
          >
            {submitting
              ? "正在掛上頌主堂聖誕樹..."
              : "✨ 叮咚！掛上頌主堂聖誕樹"}
          </button>
        </div>
      )}

      {/* STEP 3: Completion (+ Optional Voucher when enabled in Admin) */}
      {step === 3 && createdOrnament && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm text-center space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
            🎉 打卡成功！你的祝福已點亮頌主堂聖誕樹
          </div>

          <div className="space-y-1">
            <div className="text-5xl">
              {getOrnamentMeta(createdOrnament.ornament_type).emoji}
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              你是第 {createdOrnament.serial_number} 位點亮聖誕樹的平安天使！
            </h2>
            <p className="text-xs text-slate-500">
              {createdOrnament.nickname}：「{createdOrnament.wish_text}」
            </p>
          </div>

          {/* Personal Polaroid Save Box */}
          {polaroid?.personalDownloadUrl && (
            <div className="flex flex-col items-center gap-2">
              <img
                src={polaroid.personalDownloadUrl}
                alt="我的聖誕拍立得"
                className="w-44 rounded-xl shadow-md border border-slate-200"
              />
              <button
                type="button"
                onClick={downloadPersonalPolaroid}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                存進手機相簿
              </button>
            </div>
          )}

          {/* Optional Volunteer Redemption Box (controlled by Admin setting) */}
          {settings.enable_gift_voucher && (
            <div className="p-4 rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50/70 space-y-2.5">
              <div className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-800">
                <Gift className="w-4 h-4" />
                聖誕小禮物兌換券
              </div>
              <p className="text-xs text-slate-600">
                請出示此畫面給現場同工核銷領取聖誕小禮物
              </p>
              {!redeemed ? (
                <button
                  type="button"
                  disabled={redeeming}
                  onClick={handleRedeem}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-sm font-bold shadow transition cursor-pointer"
                >
                  {redeeming ? "核銷中..." : "同工點此確認核銷 ✅"}
                </button>
              ) : (
                <div className="py-2.5 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  已領取聖誕小禮物！願主賜福平安喜樂！
                </div>
              )}
            </div>
          )}

          {/* Single clean action back to Christmas Tree main page */}
          <div className="space-y-2 pt-1">
            <Link
              href="/tree"
              className="block w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow transition text-center"
            >
              🎄 回到聖誕樹主頁，看看大家的祝福
            </Link>
            <button
              type="button"
              onClick={resetForNextChild}
              className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              幫同行家人或朋友再玩一次
            </button>
          </div>
        </div>
      )}

      {/* Subtle footer links */}
      <footer className="text-center pt-3 text-xs text-slate-400 flex items-center justify-center gap-3">
        <Link href="/tree" className="hover:text-slate-600 underline">
          現場聖誕樹大螢幕
        </Link>
        <span>·</span>
        <Link href="/admin" className="hover:text-slate-600 underline">
          同工後台
        </Link>
      </footer>
    </main>
  );
}
