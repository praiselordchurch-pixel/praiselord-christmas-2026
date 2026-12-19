/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  QrCode,
  Search,
  Shuffle,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from "lucide-react";
import {
  getOrnamentMeta,
  getTreeSlot,
  type EventSettings,
  type OrnamentRecord,
} from "@/lib/types";

interface Props {
  settings: EventSettings;
  ornaments: OrnamentRecord[];
  latestId?: string | null;
  paused?: boolean;
  soundOn?: boolean;
  onToggleSound?: () => void;
  onSelectOrnament: (orn: OrnamentRecord) => void;
  onOpenKiosk?: () => void;
  showKioskControls?: boolean;
}

const CAROUSEL_INTERVAL_MS = 5000;

const SNOWFLAKES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: (i * 19 + 5) % 95,
  dur: 6 + (i % 5) * 1.6,
  delay: -(i * 0.7),
  size: 11 + (i % 3) * 4,
}));

type ZoomLevel = 1 | 1.8 | 2.6;

function getCardTypeLabel(cardType: OrnamentRecord["card_type"]) {
  if (cardType === "photo") return "真人拍立得";
  if (cardType === "doodle") return "手繪塗鴉拍立得";
  if (cardType === "character") return "可愛角色拍立得";
  return "溫馨純祝福卡";
}

/** Fisher-Yates 公平隨機洗牌（僅在非同步回呼與事件處理器呼叫） */
function shuffleIds(ids: string[], avoidFirst?: string | null): string[] {
  const arr = ids.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (avoidFirst && arr.length > 1 && arr[0] === avoidFirst) {
    const swapIdx = 1 + Math.floor(Math.random() * (arr.length - 1));
    [arr[0], arr[swapIdx]] = [arr[swapIdx], arr[0]];
  }
  return arr;
}

export function ChristmasTreeStage({
  settings,
  ornaments,
  latestId,
  paused = false,
  soundOn = true,
  onToggleSound,
  onSelectOrnament,
  onOpenKiosk,
  showKioskControls = false,
}: Props) {
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [galleryLimit, setGalleryLimit] = useState(24);
  const [autoPlay, setAutoPlay] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [upcomingIds, setUpcomingIds] = useState<string[]>([]);
  const [playedInRound, setPlayedInRound] = useState(1);
  const [isInterruptingNew, setIsInterruptingNew] = useState(false);
  const [timerEpoch, setTimerEpoch] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [siteOrigin, setSiteOrigin] = useState("");

  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  // 公平洗牌袋（Shuffle Bag）狀態：確保每一輪所有卡片都公平播過一次才重新洗牌
  const allIdsRef = useRef<string[]>([]);
  const activeIdRef = useRef<string | null>(null);
  const bagRef = useRef<string[]>([]);
  const seenInRoundRef = useRef<Set<string>>(new Set());
  const historyRef = useRef<string[]>([]);
  const handledLatestRef = useRef<string | null>(null);

  const isActive = settings.status === "active";
  const count = ornaments.length;

  // 點擊開啟 QR Code 時才產生高對比圖檔（預設關閉，不佔用一般手機觀看版面）
  useEffect(() => {
    if (
      !showQr ||
      qrDataUrl ||
      !isActive ||
      !showKioskControls ||
      typeof window === "undefined"
    ) {
      return;
    }
    let cancelled = false;
    const origin = window.location.origin;
    QRCode.toDataURL(origin, {
      width: 520,
      margin: 2,
      color: { dark: "#064e3b", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) {
          setSiteOrigin(origin);
          setQrDataUrl(url);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showQr, qrDataUrl, isActive, showKioskControls]);

  const newestFirst = useMemo(() => ornaments.slice().reverse(), [ornaments]);
  const ornamentById = useMemo(() => {
    const map = new Map<string, OrnamentRecord>();
    for (const o of ornaments) map.set(o.id, o);
    return map;
  }, [ornaments]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const hasQuery = Boolean(trimmedQuery);
  const hasMultiple = ornaments.length > 1;
  const isActivelyPlaying =
    autoPlay && !paused && !qrZoomOpen && !hasQuery && hasMultiple;

  // 同步目前有效 ID 清單到洗牌袋（保留尚未播出的卡片，不重置整輪進度！）
  const syncBagWithAllIds = useCallback((currentId: string | null) => {
    const validIds = allIdsRef.current;
    const validSet = new Set(validIds);

    // 移除已刪除或隱藏的卡片
    bagRef.current = bagRef.current.filter((id) => validSet.has(id));
    for (const id of Array.from(seenInRoundRef.current)) {
      if (!validSet.has(id)) seenInRoundRef.current.delete(id);
    }

    // 把本輪還沒記錄的新卡片隨機插進剩餘洗牌袋，避免漏播
    const inBagSet = new Set(bagRef.current);
    for (const id of validIds) {
      if (id === currentId) continue;
      if (!seenInRoundRef.current.has(id) && !inBagSet.has(id)) {
        const insertAt = Math.floor(
          Math.random() * (bagRef.current.length + 1)
        );
        bagRef.current.splice(insertAt, 0, id);
        inBagSet.add(id);
      }
    }

    // 若洗牌袋已空（代表整輪所有卡片皆公平播完！），重新洗牌開啟新的一輪
    if (bagRef.current.length === 0 && validIds.length > 1) {
      const fresh = shuffleIds(validIds, currentId);
      bagRef.current = fresh.filter((id) => id !== currentId);
      seenInRoundRef.current = new Set(currentId ? [currentId] : []);
    }
  }, []);

  const syncPreviewState = useCallback((currentId: string | null) => {
    activeIdRef.current = currentId;
    setActiveId(currentId);
    setUpcomingIds(bagRef.current.slice(0, 3));
    setPlayedInRound(Math.max(1, seenInRoundRef.current.size));
  }, []);

  // 當吊飾清單更新時，同步洗牌袋並在首次載入時隨機抽第一張
  const idsSignature = useMemo(
    () => ornaments.map((o) => o.id).join("|"),
    [ornaments]
  );

  useEffect(() => {
    const ids = idsSignature ? idsSignature.split("|") : [];
    allIdsRef.current = ids;

    const initTimer = setTimeout(() => {
      if (ids.length === 0) {
        bagRef.current = [];
        seenInRoundRef.current.clear();
        historyRef.current = [];
        syncPreviewState(null);
        return;
      }

      const validSet = new Set(ids);
      let current = activeIdRef.current;

      if (!current || !validSet.has(current)) {
        // 首次開啟或原卡片被下架：整組公平洗牌並抽出第一張
        const shuffled = shuffleIds(ids);
        current = shuffled[0];
        bagRef.current = shuffled.slice(1);
        seenInRoundRef.current = new Set([current]);
        syncPreviewState(current);
      } else {
        // 清單有新增或變動：保留本輪剩餘洗牌袋，絕不重頭播！
        syncBagWithAllIds(current);
        syncPreviewState(current);
      }
    }, 0);

    return () => clearTimeout(initTimer);
  }, [idsSignature, syncBagWithAllIds, syncPreviewState]);

  // 保留「新吊飾即時插播」規則：插播滿 5 秒，之後接著跑本輪剩餘的公平隨機袋！
  useEffect(() => {
    if (!latestId || latestId === handledLatestRef.current) return;
    handledLatestRef.current = latestId;

    const t = setTimeout(() => {
      const prev = activeIdRef.current;
      if (prev && prev !== latestId) {
        historyRef.current.push(prev);
        if (historyRef.current.length > 50) historyRef.current.shift();
      }
      // 從剩餘洗牌袋移除此新卡，並標記為本輪已播，其餘卡片順暢接續！
      bagRef.current = bagRef.current.filter((id) => id !== latestId);
      seenInRoundRef.current.add(latestId);
      syncBagWithAllIds(latestId);
      setIsInterruptingNew(true);
      syncPreviewState(latestId);
      setTimerEpoch((n) => n + 1);
    }, 0);

    return () => clearTimeout(t);
  }, [latestId, syncBagWithAllIds, syncPreviewState]);

  // 抽下一張公平隨機卡片
  const drawNextRandom = useCallback(() => {
    const validIds = allIdsRef.current;
    if (validIds.length <= 1) return;

    const current = activeIdRef.current;
    syncBagWithAllIds(current);

    let nextId = bagRef.current.shift();
    if (!nextId) {
      const fresh = shuffleIds(validIds, current);
      nextId = fresh[0];
      bagRef.current = fresh.slice(1);
      seenInRoundRef.current = new Set();
    }

    if (current && current !== nextId) {
      historyRef.current.push(current);
      if (historyRef.current.length > 50) historyRef.current.shift();
    }

    seenInRoundRef.current.add(nextId);
    // 若剛好抽完最後一張，先預先洗好下一輪讓右側「即將輪播」與預載不空白
    if (bagRef.current.length === 0 && validIds.length > 1) {
      const nextRound = shuffleIds(validIds, nextId);
      bagRef.current = nextRound.filter((id) => id !== nextId);
      seenInRoundRef.current = new Set([nextId]);
    }

    setIsInterruptingNew(false);
    syncPreviewState(nextId);
  }, [syncBagWithAllIds, syncPreviewState]);

  // 精準 5 秒自動公平隨機輪播
  useEffect(() => {
    if (!isActivelyPlaying) return;
    const timer = setInterval(() => {
      drawNextRandom();
    }, CAROUSEL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isActivelyPlaying, timerEpoch, drawNextRandom]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && stageContainerRef.current) {
        await stageContainerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // 忽略部分行動瀏覽器不支援 Fullscreen API
    }
  }

  function cycleZoom() {
    setZoom((prev) => (prev === 1 ? 1.8 : prev === 1.8 ? 2.6 : 1));
  }

  // 依據目前掛載數量與放大倍率，自動調整吊飾尺寸（支援 1 顆～524 顆零重疊美觀呈現）
  const ornamentDensity = useMemo(() => {
    const eff = count / zoom;
    if (eff <= 36) {
      return {
        cls: "w-9 h-9 sm:w-11 sm:h-11 text-lg sm:text-xl border-2",
        showEmoji: true,
      };
    }
    if (eff <= 105) {
      return {
        cls: "w-6 h-6 sm:w-8 sm:h-8 text-xs sm:text-base border-2",
        showEmoji: true,
      };
    }
    if (eff <= 220) {
      return {
        cls: "w-5 h-5 sm:w-6 sm:h-6 text-[10px] sm:text-xs border",
        showEmoji: true,
      };
    }
    if (eff <= 360) {
      return {
        cls: "w-3.5 h-3.5 sm:w-4 sm:h-4 text-[8px] sm:text-[10px] border",
        showEmoji: true,
      };
    }
    // 361～524+ 顆在 1x 全景呈現璀璨星光彩球，點 1.8x/2.6x 放大或輪播聚光燈時自動顯出清晰圖案！
    return {
      cls: "w-2.5 h-2.5 sm:w-3 sm:h-3 text-[8px] border",
      showEmoji: zoom > 1,
    };
  }, [count, zoom]);

  const showPhotoDot = count / zoom <= 100;

  const matchedIdSet = useMemo(() => {
    if (!trimmedQuery) return null;
    const cleanNum = trimmedQuery.replace(/^#/, "");
    const set = new Set<string>();
    for (const o of ornaments) {
      if (
        o.nickname.toLowerCase().includes(trimmedQuery) ||
        o.wish_text.toLowerCase().includes(trimmedQuery) ||
        String(o.serial_number) === cleanNum
      ) {
        set.add(o.id);
      }
    }
    return set;
  }, [ornaments, trimmedQuery]);

  const galleryList = useMemo(() => {
    if (!matchedIdSet) return newestFirst;
    return newestFirst.filter((o) => matchedIdSet.has(o.id));
  }, [newestFirst, matchedIdSet]);

  const visibleGallery = galleryList.slice(0, galleryLimit);

  // 決定目前顯示的輪播主卡與即將輪播卡片
  const activeCarouselItem = useMemo(() => {
    if (matchedIdSet) {
      if (activeId && matchedIdSet.has(activeId)) {
        return ornamentById.get(activeId) ?? galleryList[0] ?? null;
      }
      return galleryList[0] ?? null;
    }
    if (activeId && ornamentById.has(activeId)) {
      return ornamentById.get(activeId)!;
    }
    return newestFirst[0] ?? null;
  }, [matchedIdSet, activeId, ornamentById, galleryList, newestFirst]);

  const upcomingItems = useMemo(() => {
    if (matchedIdSet) {
      return galleryList
        .filter((o) => o.id !== activeCarouselItem?.id)
        .slice(0, 2);
    }
    const items: OrnamentRecord[] = [];
    for (const id of upcomingIds) {
      const rec = ornamentById.get(id);
      if (rec && rec.id !== activeCarouselItem?.id) {
        items.push(rec);
      }
      if (items.length >= 2) break;
    }
    return items;
  }, [matchedIdSet, galleryList, upcomingIds, ornamentById, activeCarouselItem]);

  // 背景預載接下來 3 張隨機輪播拍立得圖片，切換零延遲、不閃爍！
  useEffect(() => {
    for (const id of upcomingIds.slice(0, 3)) {
      const rec = ornamentById.get(id);
      if (rec?.photo_url) {
        const img = new window.Image();
        img.src = rec.photo_url;
      }
    }
  }, [upcomingIds, ornamentById]);

  function jumpToCard(id: string) {
    const prev = activeIdRef.current;
    if (prev && prev !== id) {
      historyRef.current.push(prev);
      if (historyRef.current.length > 50) historyRef.current.shift();
    }
    bagRef.current = bagRef.current.filter((item) => item !== id);
    seenInRoundRef.current.add(id);
    syncBagWithAllIds(id);
    setIsInterruptingNew(false);
    syncPreviewState(id);
    setTimerEpoch((n) => n + 1);
  }

  function stepNext() {
    if (matchedIdSet) {
      if (galleryList.length <= 1) return;
      const curIdx = galleryList.findIndex(
        (o) => o.id === activeCarouselItem?.id
      );
      const next = galleryList[(curIdx + 1) % galleryList.length];
      if (next) jumpToCard(next.id);
      return;
    }
    drawNextRandom();
    setTimerEpoch((n) => n + 1);
  }

  function stepPrev() {
    if (matchedIdSet) {
      if (galleryList.length <= 1) return;
      const curIdx = galleryList.findIndex(
        (o) => o.id === activeCarouselItem?.id
      );
      const prev =
        galleryList[(curIdx - 1 + galleryList.length) % galleryList.length];
      if (prev) jumpToCard(prev.id);
      return;
    }

    const validSet = new Set(allIdsRef.current);
    while (historyRef.current.length > 0) {
      const prevId = historyRef.current.pop()!;
      if (validSet.has(prevId) && prevId !== activeIdRef.current) {
        if (activeIdRef.current) {
          bagRef.current.unshift(activeIdRef.current);
        }
        setIsInterruptingNew(false);
        syncPreviewState(prevId);
        setTimerEpoch((n) => n + 1);
        return;
      }
    }
    // 沒有上一張紀錄時，直接隨機換一張
    drawNextRandom();
    setTimerEpoch((n) => n + 1);
  }

  const stageWidthPx = zoom === 1 ? undefined : zoom === 1.8 ? 820 : 1200;

  return (
    <div className="space-y-4">
      {/* ==================== SINGLE-SCREEN 100dvh SHOWCASE (NO SCROLL NEEDED!) ==================== */}
      <div
        ref={stageContainerRef}
        className={`relative flex flex-col overflow-hidden bg-gradient-to-b from-slate-950 via-emerald-950 to-slate-900 text-white shadow-xl border border-emerald-800/60 ${
          isFullscreen
            ? "h-screen w-screen rounded-none"
            : "h-[calc(100dvh-1.25rem)] min-h-[580px] rounded-2xl sm:rounded-3xl"
        }`}
      >
        {/* Animated snowfall */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {SNOWFLAKES.map((f) => (
            <span
              key={f.id}
              className="snowflake"
              style={{
                left: `${f.left}%`,
                fontSize: `${f.size}px`,
                animationDuration: `${f.dur}s`,
                animationDelay: `${f.delay}s`,
              }}
            >
              ❄
            </span>
          ))}
        </div>

        {/* 1. Ultra-Compact Top Bar (Single Row, saves vertical space!) */}
        <header className="relative z-20 shrink-0 px-3 sm:px-5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/35 backdrop-blur-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg sm:text-xl shrink-0">🎄</span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-lg font-extrabold text-amber-50 truncate">
                  {settings.event_title}
                </h1>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/35 text-[11px] sm:text-xs font-extrabold text-amber-200">
                  ✨ {count} 顆
                </span>
              </div>
              {!isActive && (
                <div className="text-[11px] text-emerald-200/90 truncate">
                  🔒 活動已圓滿結束 · {settings.ended_message}
                </div>
              )}
            </div>
          </div>

          {/* Compact Utility Buttons */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                searchOpen || trimmedQuery
                  ? "bg-amber-400 text-slate-950 border-amber-300"
                  : "bg-white/10 hover:bg-white/20 text-white border-white/15"
              }`}
              title="搜尋暱稱或編號"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">找吊飾</span>
            </button>

            <button
              type="button"
              onClick={cycleZoom}
              className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                zoom > 1
                  ? "bg-amber-400 text-slate-950 border-amber-300"
                  : "bg-white/10 hover:bg-white/20 text-white border-white/15"
              }`}
              title="切換聖誕樹縮放倍率"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              <span className="text-[11px] font-bold">
                {zoom === 1 ? "1x" : `${zoom}x`}
              </span>
            </button>

            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title="開關叮咚音效"
              >
                {soundOn ? (
                  <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-300" />
                )}
                <span className="hidden md:inline">
                  {soundOn ? "叮咚" : "靜音"}
                </span>
              </button>
            )}

            {isActive && showKioskControls && (
              <button
                type="button"
                onClick={() => {
                  setShowQr((prev) => {
                    const next = !prev;
                    if (!next) setQrZoomOpen(false);
                    return next;
                  });
                }}
                className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                  showQr
                    ? "bg-white/15 hover:bg-white/25 text-white border-amber-300/60"
                    : "bg-white/10 hover:bg-white/20 text-slate-300 border-white/15"
                }`}
                title={showQr ? "隱藏左上角掃碼 QR Code" : "顯示左上角掃碼 QR Code"}
                aria-label={showQr ? "隱藏 QR Code" : "顯示 QR Code"}
              >
                <QrCode
                  className={`w-3.5 h-3.5 ${
                    showQr ? "text-amber-300" : "text-slate-300"
                  }`}
                />
                <span className="hidden md:inline">
                  {showQr ? "QR開" : "QR關"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition cursor-pointer"
              title={isFullscreen ? "離開全螢幕" : "全螢幕展示"}
              aria-label={isFullscreen ? "離開全螢幕" : "全螢幕展示"}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            {isActive && showKioskControls && onOpenKiosk && (
              <button
                type="button"
                onClick={onOpenKiosk}
                className="px-2.5 sm:px-3.5 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 hover:opacity-95 text-slate-950 text-xs font-extrabold shadow cursor-pointer whitespace-nowrap"
              >
                🎄 掛吊飾
              </button>
            )}
          </div>
        </header>

        {/* Expandable Floating Search Bar */}
        {searchOpen && (
          <div className="relative z-20 shrink-0 px-3 sm:px-5 py-2 bg-slate-900/85 border-b border-white/10 flex items-center gap-2">
            <Search className="w-4 h-4 text-amber-300 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setGalleryLimit(24);
              }}
              placeholder="輸入暱稱、祝福關鍵字或 #編號（樹上會立刻發光標記）..."
              className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-emerald-200/70 focus:outline-none"
              autoFocus
            />
            {matchedIdSet && (
              <span className="text-xs font-bold text-amber-300 shrink-0">
                找到 {matchedIdSet.size} 顆
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchOpen(false);
              }}
              className="p-1 rounded-full hover:bg-white/10 text-emerald-200 cursor-pointer"
              aria-label="關閉搜尋"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 2. Main Responsive Body: Portrait = Tree TOP + Carousel BOTTOM | Landscape (lg:) = Tree LEFT + Carousel RIGHT */}
        <div className="relative z-10 flex-1 min-h-0 flex flex-col lg:flex-row gap-2 sm:gap-3 p-2 sm:p-3.5">
          {/* TREE PANEL WRAPPER (keeps Top-Left QR fixed even when tree zooms/scrolls) */}
          <div className="relative flex-1 min-h-0 flex flex-col">
            {/* Fixed Top-Left Scan QR Code Card (Option A) */}
            {isActive && showKioskControls && showQr && qrDataUrl && (
              <button
                type="button"
                onClick={() => setQrZoomOpen(true)}
                title="點擊放大 QR Code 讓全場掃描"
                className="group absolute top-1 left-1 sm:top-2 sm:left-2 z-20 bg-white/95 hover:bg-white text-slate-900 rounded-2xl p-2 sm:p-2.5 lg:p-3 border-2 border-amber-300/90 shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition hover:scale-[1.03] cursor-pointer text-center w-[104px] sm:w-[144px] lg:w-[176px] xl:w-[196px]"
              >
                <div className="text-[11px] sm:text-xs lg:text-sm font-extrabold text-emerald-900 leading-tight mb-1 sm:mb-1.5">
                  📱 掃碼掛祝福
                </div>
                <div className="rounded-xl bg-white p-0.5 sm:p-1 border border-emerald-100">
                  <img
                    src={qrDataUrl}
                    alt="掃描 QR Code 參加頌主聖誕2026"
                    className="w-full h-auto aspect-square block rounded-lg"
                  />
                </div>
                <div className="mt-1 text-[10px] sm:text-[11px] font-bold text-slate-500 group-hover:text-emerald-700 transition leading-tight">
                  點此放大 🔍
                </div>
              </button>
            )}

            {/* TREE VIEWPORT */}
            <div
              style={zoom === 1 ? { containerType: "size" } : undefined}
              className={`relative flex-1 min-h-0 flex items-center justify-center ${
                zoom > 1
                  ? "overflow-auto cursor-grab active:cursor-grabbing"
                  : "overflow-hidden"
              }`}
            >
            <div
              style={
                zoom === 1
                  ? {
                      width: "min(100cqw, calc(100cqh * 10 / 11))",
                      height: "min(100cqh, calc(100cqw * 11 / 10))",
                    }
                  : {
                      width: `${stageWidthPx}px`,
                      aspectRatio: "10 / 11",
                    }
              }
              className="relative select-none shrink-0"
            >
              {/* Full Lush 3-Tier Pine Tree SVG */}
              <svg
                viewBox="0 0 400 440"
                className="w-full h-full drop-shadow-[0_12px_28px_rgba(0,0,0,0.45)]"
                aria-label="頌主堂發光聖誕樹"
              >
                <defs>
                  <linearGradient id="treeGradMain" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="50%" stopColor="#047857" />
                    <stop offset="100%" stopColor="#064e3b" />
                  </linearGradient>
                  <radialGradient id="starGlowMain" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                  </radialGradient>
                </defs>

                <ellipse
                  cx="200"
                  cy="420"
                  rx="178"
                  ry="20"
                  fill="rgba(255,255,255,0.14)"
                />
                <rect
                  x="176"
                  y="372"
                  width="48"
                  height="48"
                  rx="8"
                  fill="#78350f"
                />

                <polygon
                  points="200,52 114,170 286,170"
                  fill="url(#treeGradMain)"
                />
                <polygon
                  points="200,108 82,262 318,262"
                  fill="url(#treeGradMain)"
                />
                <polygon
                  points="200,174 44,378 356,378"
                  fill="url(#treeGradMain)"
                />

                {/* Warm Garland Arcs */}
                <path
                  d="M140 154 Q200 178 260 154"
                  stroke="#fde047"
                  strokeWidth="2.5"
                  fill="none"
                  strokeDasharray="6 8"
                  opacity="0.65"
                />
                <path
                  d="M108 242 Q200 272 292 242"
                  stroke="#fca5a5"
                  strokeWidth="2.5"
                  fill="none"
                  strokeDasharray="6 8"
                  opacity="0.65"
                />
                <path
                  d="M72 338 Q200 372 328 338"
                  stroke="#fde047"
                  strokeWidth="2.5"
                  fill="none"
                  strokeDasharray="6 8"
                  opacity="0.65"
                />

                {/* Fairy Lights */}
                <circle
                  cx="170"
                  cy="128"
                  r="3.5"
                  fill="#fef08a"
                  className="fairy-light"
                  style={{ animationDuration: "2.1s" }}
                />
                <circle
                  cx="232"
                  cy="136"
                  r="3.5"
                  fill="#fca5a5"
                  className="fairy-light"
                  style={{ animationDuration: "2.7s" }}
                />
                <circle
                  cx="135"
                  cy="218"
                  r="3.5"
                  fill="#93c5fd"
                  className="fairy-light"
                  style={{ animationDuration: "1.9s" }}
                />
                <circle
                  cx="265"
                  cy="222"
                  r="3.5"
                  fill="#fef08a"
                  className="fairy-light"
                  style={{ animationDuration: "2.4s" }}
                />
                <circle
                  cx="102"
                  cy="318"
                  r="3.5"
                  fill="#fca5a5"
                  className="fairy-light"
                  style={{ animationDuration: "2.2s" }}
                />
                <circle
                  cx="298"
                  cy="322"
                  r="3.5"
                  fill="#fef08a"
                  className="fairy-light"
                  style={{ animationDuration: "2.8s" }}
                />
                <circle
                  cx="200"
                  cy="296"
                  r="3.5"
                  fill="#bbf7d0"
                  className="fairy-light"
                  style={{ animationDuration: "2.0s" }}
                />

                {/* Glowing Star Topper */}
                <circle cx="200" cy="44" r="34" fill="url(#starGlowMain)" />
                <text x="200" y="54" textAnchor="middle" fontSize="38">
                  🌟
                </text>
              </svg>

              {/* ALL Ornaments Overlay (322+ capacity!) */}
              {ornaments.map((o, idx) => {
                const slot = getTreeSlot(idx);
                const meta = getOrnamentMeta(o.ornament_type);
                const isNew = o.id === latestId;
                const isMatched = matchedIdSet ? matchedIdSet.has(o.id) : false;
                const isDimmed = matchedIdSet !== null && !isMatched;
                const isCarouselSpotlight =
                  !matchedIdSet && activeCarouselItem?.id === o.id;

                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      jumpToCard(o.id);
                      onSelectOrnament(o);
                    }}
                    style={{
                      left: `${slot.x}%`,
                      top: `${slot.y}%`,
                      backgroundColor: meta.bg,
                      borderColor: meta.ring,
                    }}
                    className={`ornament-btn rounded-full flex items-center justify-center cursor-pointer leading-none transition-all duration-300 ${ornamentDensity.cls} ${
                      isMatched
                        ? "z-40 scale-150 ring-4 ring-amber-300 shadow-[0_0_28px_rgba(253,224,71,1)] animate-pulse"
                        : isCarouselSpotlight
                          ? "z-30 scale-150 ring-4 ring-amber-300 shadow-[0_0_26px_rgba(253,224,71,0.95)]"
                          : isNew
                            ? "ornament-new z-30 ring-4 ring-amber-300 shadow-[0_0_24px_rgba(253,224,71,0.95)]"
                            : isDimmed
                              ? "opacity-25 scale-90"
                              : count <= 140
                                ? "ornament-swing shadow-md"
                                : "shadow-sm"
                    }`}
                    title={`#${o.serial_number} ${o.nickname}：${o.wish_text}`}
                  >
                    {(ornamentDensity.showEmoji ||
                      isCarouselSpotlight ||
                      isMatched ||
                      isNew) && <span>{meta.emoji}</span>}
                    {showPhotoDot && o.photo_url && (
                      <span
                        className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-red-600 text-white text-[9px] flex items-center justify-center shadow"
                        title="內含拍立得卡片"
                      >
                        🖼️
                      </span>
                    )}
                  </button>
                );
              })}

              {count === 0 && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-4">
                  <div className="bg-black/55 backdrop-blur-sm px-4 py-2.5 rounded-2xl text-xs font-semibold text-amber-100 border border-white/15 text-center">
                    🎄 聖誕樹正等著第一顆發光吊飾！
                  </div>
                </div>
              )}
            </div>
            </div>
          </div>

          {/* 3. IN-VIEWPORT FAIR RANDOM SPOTLIGHT CAROUSEL DOCK */}
          <aside
            aria-label="現場拍立得與祝福卡片公平隨機輪播"
            className="shrink-0 lg:w-[370px] xl:w-[410px] lg:h-full flex flex-col justify-center"
          >
            <div className="bg-white/95 text-slate-900 rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-2xl border-2 border-amber-300/80 flex flex-col gap-2.5 lg:h-full lg:max-h-[680px]">
              {/* Dock Top Controls */}
              <div className="space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isInterruptingNew ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-extrabold shrink-0">
                        <Sparkles className="w-3 h-3" />
                        新掛上插播！
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold shrink-0">
                        <Shuffle className="w-3 h-3" />
                        {isActivelyPlaying ? "5 秒隨機輪播" : "精選卡片"}
                      </span>
                    )}
                    {count > 0 && (
                      <span className="text-[11px] font-bold text-slate-500 truncate">
                        {matchedIdSet
                          ? `搜尋 ${galleryList.length} 則`
                          : `本輪 ${Math.min(playedInRound, count)} / ${count}`}
                      </span>
                    )}
                  </div>

                  {count > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={stepPrev}
                        className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                        aria-label="上一張"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAutoPlay((p) => !p);
                          setTimerEpoch((n) => n + 1);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold cursor-pointer"
                      >
                        {autoPlay ? (
                          <>
                            <Pause className="w-3 h-3" />
                            <span>暫停</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>播放</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={stepNext}
                        className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                        aria-label="下一張"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Smooth 5-Second Visual Countdown Progress Bar */}
                <div className="h-1 w-full rounded-full bg-slate-200/90 overflow-hidden">
                  {isActivelyPlaying && activeCarouselItem ? (
                    <div
                      key={`${activeCarouselItem.id}-${timerEpoch}`}
                      className="h-full w-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500 carousel-progress-bar"
                    />
                  ) : (
                    <div className="h-full w-full rounded-full bg-slate-300/60" />
                  )}
                </div>
              </div>

              {/* Active Spotlight Card with Smooth Enter Animation */}
              {activeCarouselItem ? (
                (() => {
                  const meta = getOrnamentMeta(activeCarouselItem.ornament_type);
                  return (
                    <div
                      key={activeCarouselItem.id}
                      onClick={() => onSelectOrnament(activeCarouselItem)}
                      className="carousel-enter flex-1 min-h-0 flex flex-row lg:flex-col items-center gap-3 cursor-pointer group"
                    >
                      {/* Fixed-Aspect Polaroid Frame */}
                      <div className="shrink-0 h-[136px] sm:h-[168px] lg:h-auto lg:w-52 xl:w-56 aspect-[42/52]">
                        {activeCarouselItem.photo_url ? (
                          <img
                            key={activeCarouselItem.photo_url}
                            src={activeCarouselItem.photo_url}
                            alt={`${activeCarouselItem.nickname} 的聖誕拍立得`}
                            className="w-full h-full rounded-xl shadow-md border border-slate-200 bg-slate-100 object-cover group-hover:scale-[1.02] transition"
                          />
                        ) : (
                          <div className="w-full h-full rounded-2xl p-3 flex flex-col items-center justify-center text-center bg-gradient-to-br from-emerald-800 to-red-800 text-white shadow-md border-4 border-amber-200/80 space-y-1.5">
                            <div className="text-4xl lg:text-5xl">
                              {meta.emoji}
                            </div>
                            <div className="text-[11px] lg:text-xs font-bold text-amber-200 leading-tight">
                              {settings.event_title}
                            </div>
                            <div className="text-[10px] text-white/85">
                              ✨ 聖誕祝福小卡 ✨
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Name + Big Readable Blessing */}
                      <div className="flex-1 min-w-0 w-full space-y-1.5 sm:space-y-2 lg:text-center">
                        <div className="flex items-center lg:justify-center gap-2">
                          <span
                            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-base sm:text-lg border-2 shrink-0"
                            style={{
                              backgroundColor: meta.bg,
                              borderColor: meta.ring,
                            }}
                          >
                            {meta.emoji}
                          </span>
                          <div className="min-w-0 text-left">
                            <div className="text-sm sm:text-base lg:text-lg font-extrabold text-slate-900 truncate">
                              {activeCarouselItem.nickname}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              #{activeCarouselItem.serial_number} ·{" "}
                              {getCardTypeLabel(activeCarouselItem.card_type)}
                            </div>
                          </div>
                        </div>

                        <div className="p-2.5 sm:p-3 rounded-xl bg-emerald-50/80 border border-emerald-200/80 text-left">
                          <div className="text-[11px] font-bold text-emerald-700 mb-0.5">
                            💌 聖誕祝福與禱告
                          </div>
                          <p className="text-xs sm:text-sm lg:text-base font-bold text-slate-800 leading-snug line-clamp-3 break-words">
                            「{activeCarouselItem.wish_text}」
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="py-6 text-center space-y-1.5">
                  <div className="text-3xl">🎁</div>
                  <div className="text-xs sm:text-sm font-bold text-slate-700">
                    等待第一位平安天使登場！
                  </div>
                  <div className="text-xs text-slate-500">
                    掃描立牌 QR Code，你的拍立得與祝福就會在這裡隨機輪播展示 ✨
                  </div>
                </div>
              )}

              {/* Up-Next Mini Previews (Landscape) */}
              {upcomingItems.length > 0 && (
                <div className="hidden lg:block pt-2 border-t border-slate-200/80 space-y-1.5 shrink-0">
                  <div className="text-[11px] font-bold text-slate-400">
                    即將隨機輪播
                  </div>
                  {upcomingItems.map((item) => {
                    const m = getOrnamentMeta(item.ornament_type);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => jumpToCard(item.id)}
                        className="w-full text-left p-1.5 rounded-xl bg-slate-50 hover:bg-amber-50 border border-slate-200 transition flex items-center gap-2 cursor-pointer"
                      >
                        {item.photo_url ? (
                          <img
                            src={item.photo_url}
                            alt={item.nickname}
                            className="w-8 h-10 object-cover rounded-md border border-slate-200 shrink-0 bg-white"
                          />
                        ) : (
                          <div
                            className="w-8 h-10 rounded-md flex items-center justify-center text-base shrink-0"
                            style={{ backgroundColor: m.bg }}
                          >
                            {m.emoji}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-800 truncate">
                            #{item.serial_number} {m.emoji} {item.nickname}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {item.wish_text}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Link to Photo Booth when Active (Landscape) */}
              {isActive && showKioskControls && !isFullscreen && (
                <div className="hidden lg:flex gap-2 pt-1 shrink-0">
                  <Link
                    href="/"
                    className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold text-center transition"
                  >
                    📸 去拍拍立得
                  </Link>
                  {onOpenKiosk && (
                    <button
                      type="button"
                      onClick={onOpenKiosk}
                      className="flex-1 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs font-extrabold shadow cursor-pointer"
                    >
                      🎄 免手機代操
                    </button>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Fullscreen-compatible Centered QR Zoom Modal */}
        {qrZoomOpen && isActive && qrDataUrl && (
          <div
            onClick={() => setQrZoomOpen(false)}
            className="absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative bg-white text-slate-900 rounded-3xl p-5 sm:p-7 max-w-sm w-full text-center shadow-2xl border-4 border-amber-300 space-y-3"
            >
              <button
                type="button"
                onClick={() => setQrZoomOpen(false)}
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                aria-label="關閉放大 QR Code"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="space-y-0.5 pr-6 pl-6">
                <div className="text-xs font-bold text-emerald-700">
                  🎄 {settings.event_title}
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  手機掃碼・一起點亮聖誕樹！
                </h3>
              </div>
              <div className="p-2 rounded-2xl bg-white border-2 border-emerald-100 inline-block shadow-inner">
                <img
                  src={qrDataUrl}
                  alt="放大掃描 QR Code"
                  className="w-60 h-60 sm:w-72 sm:h-72 block rounded-xl"
                />
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-600">
                免下載 APP・拍立得／可愛角色／手寫祝福 10 秒上樹 ✨
              </p>
              {siteOrigin && (
                <div className="text-[11px] font-mono text-slate-400 break-all">
                  {siteOrigin}
                </div>
              )}
              <button
                type="button"
                onClick={() => setQrZoomOpen(false)}
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                縮回左上角
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ==================== SCROLLABLE FULL GALLERY BELOW THE FOLD ==================== */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-sm text-slate-800">
            ✨ {matchedIdSet ? "搜尋結果" : "所有聖誕祝福與拍立得牆"}（往下翻看全部・點卡片看大圖）
          </h2>
          <span className="text-xs text-slate-500">
            顯示 {visibleGallery.length} / 共 {galleryList.length} 則
          </span>
        </div>

        {visibleGallery.length === 0 ? (
          <div className="text-center text-xs text-slate-500 py-6">
            {matchedIdSet
              ? "找不到符合這個暱稱或編號的吊飾，試試看其他關鍵字！"
              : "目前還沒有吊飾，掃描 QR Code 成為第 1 位點亮頌主堂聖誕樹的平安天使吧！"}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {visibleGallery.map((o) => {
                const meta = getOrnamentMeta(o.ornament_type);
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      jumpToCard(o.id);
                      onSelectOrnament(o);
                    }}
                    className="text-left p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50/50 hover:border-emerald-400 border border-slate-200 transition flex items-center gap-2.5 min-w-0 cursor-pointer"
                  >
                    {o.photo_url ? (
                      <img
                        src={o.photo_url}
                        alt={o.nickname}
                        loading="lazy"
                        className="w-11 h-14 object-cover rounded-lg shrink-0 border border-slate-200 bg-white"
                      />
                    ) : (
                      <div
                        className="w-11 h-14 rounded-lg shrink-0 flex items-center justify-center text-2xl"
                        style={{ backgroundColor: meta.bg }}
                      >
                        {meta.emoji}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        #{o.serial_number} {meta.emoji} {o.nickname}
                      </div>
                      <div className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                        {o.wish_text}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {galleryList.length > visibleGallery.length && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => setGalleryLimit((prev) => prev + 36)}
                  className="px-5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition cursor-pointer"
                >
                  載入更多祝福（還有 {galleryList.length - visibleGallery.length} 則）
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
