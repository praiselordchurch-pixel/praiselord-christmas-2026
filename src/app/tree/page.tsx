"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChristmasTreeStage } from "@/components/ChristmasTreeStage";
import { KioskQuickHangModal } from "@/components/KioskQuickHangModal";
import { OrnamentDetailModal } from "@/components/OrnamentDetailModal";
import { playDingDong } from "@/lib/sound";
import {
  DEFAULT_EVENT_SETTINGS,
  getOrnamentMeta,
  type EventSettings,
  type OrnamentRecord,
} from "@/lib/types";

export default function LiveTreePage() {
  const [settings, setSettings] = useState<EventSettings>(
    DEFAULT_EVENT_SETTINGS
  );
  const [ornaments, setOrnaments] = useState<OrnamentRecord[]>([]);
  const [latestId, setLatestId] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [selectedDetail, setSelectedDetail] = useState<OrnamentRecord | null>(
    null
  );
  const [kioskOpen, setKioskOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<{
    emoji: string;
    text: string;
  } | null>(null);

  const knownIdsRef = useRef<Set<string>>(new Set());
  const lastListSigRef = useRef<string>("");
  const lastSettingsSigRef = useRef<string>("");
  const initialLoadedRef = useRef(false);
  const soundOnRef = useRef(soundOn);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  const showToast = useCallback((emoji: string, text: string) => {
    setLiveToast({ emoji, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setLiveToast(null), 4800);
  }, []);

  const fetchTreeData = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const res = await fetch("/api/event");
      if (!res.ok) return;
      const data = await res.json();

      if (data.settings) {
        const nextSettingsSig = `${data.settings.status}|${data.settings.event_title}|${data.settings.ended_message}|${data.settings.enable_gift_voucher ? 1 : 0}`;
        if (nextSettingsSig !== lastSettingsSigRef.current) {
          lastSettingsSigRef.current = nextSettingsSig;
          setSettings(data.settings);
          if (data.settings.status === "ended") {
            setKioskOpen(false);
          }
        }
      }

      if (Array.isArray(data.ornaments)) {
        const list: OrnamentRecord[] = data.ornaments;

        if (initialLoadedRef.current) {
          const newlyArrived = list.filter(
            (o) => !knownIdsRef.current.has(o.id)
          );
          if (newlyArrived.length > 0) {
            const newest = newlyArrived[newlyArrived.length - 1];
            setLatestId(newest.id);
            if (soundOnRef.current) {
              playDingDong();
            }
            const meta = getOrnamentMeta(newest.ornament_type);
            showToast(
              meta.emoji,
              `叮咚！${newest.nickname} 剛掛上祝福：「${newest.wish_text}」`
            );
          }
        } else {
          initialLoadedRef.current = true;
        }

        const nextListSig = list
          .map((o) => `${o.id}:${o.is_redeemed ? 1 : 0}`)
          .join("|");
        if (nextListSig !== lastListSigRef.current) {
          lastListSigRef.current = nextListSig;
          knownIdsRef.current = new Set(list.map((o) => o.id));
          setOrnaments(list);
        }
      }
    } catch {
      // 忽略單次輪詢網路抖動，3 秒後自動重試
    }
  }, [showToast]);

  useEffect(() => {
    const initial = setTimeout(() => {
      void fetchTreeData();
    }, 0);
    const timer = setInterval(() => {
      void fetchTreeData();
    }, 3000);
    const onVisible = () => {
      if (!document.hidden) {
        void fetchTreeData();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchTreeData]);

  function handleKioskCreated(created: OrnamentRecord) {
    knownIdsRef.current.add(created.id);
    setOrnaments((prev) => [...prev, created]);
    setLatestId(created.id);
    if (soundOn) playDingDong();
    const meta = getOrnamentMeta(created.ornament_type);
    const giftSuffix = settings.enable_gift_voucher ? "請發放聖誕小禮物 🎁" : "願主賜福平安喜樂 ✨";
    showToast(
      meta.emoji,
      `叮咚！第 ${created.serial_number} 位平安天使（${created.nickname}）已點亮！${giftSuffix}`
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-2 sm:px-3 py-2.5 pb-10 space-y-4">
      <ChristmasTreeStage
        settings={settings}
        ornaments={ornaments}
        latestId={latestId}
        paused={Boolean(selectedDetail) || kioskOpen}
        soundOn={soundOn}
        onToggleSound={() => {
          const next = !soundOn;
          setSoundOn(next);
          if (next) playDingDong();
        }}
        onSelectOrnament={(o) => setSelectedDetail(o)}
        onOpenKiosk={() => setKioskOpen(true)}
        showKioskControls={true}
      />

      <footer className="text-center pt-1 text-xs text-slate-400 flex items-center justify-center gap-3">
        {settings.status === "active" && (
          <>
            <Link href="/" className="hover:text-slate-600 underline">
              📱 手機拍貼入口
            </Link>
            <span>·</span>
          </>
        )}
        <Link href="/admin" className="hover:text-slate-600 underline">
          🔐 同工管理後台
        </Link>
      </footer>

      <OrnamentDetailModal
        ornament={selectedDetail}
        eventTitle={settings.event_title}
        onClose={() => setSelectedDetail(null)}
      />

      <KioskQuickHangModal
        open={kioskOpen && settings.status === "active"}
        eventTitle={settings.event_title}
        enableGiftVoucher={settings.enable_gift_voucher}
        onClose={() => setKioskOpen(false)}
        onCreated={handleKioskCreated}
      />

      {/* Live Ding-Dong Toast Banner */}
      {liveToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white px-4 py-3 rounded-2xl shadow-2xl border border-amber-400/50 flex items-center gap-2.5 max-w-[92vw]">
          <span className="text-2xl shrink-0">{liveToast.emoji}</span>
          <span className="text-xs sm:text-sm font-bold leading-snug">
            {liveToast.text}
          </span>
        </div>
      )}
    </main>
  );
}
