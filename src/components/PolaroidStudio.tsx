"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Download,
  Eraser,
  ImagePlus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  drawPolaroidOnCanvas,
  renderPolaroidDataUrl,
} from "@/lib/polaroid-canvas";
import {
  CHARACTERS,
  POLAROID_CAPTIONS,
  STICKER_PRESETS,
  type CardType,
  type DoodleStroke,
  type FrameStyle,
  type StickerItem,
} from "@/lib/types";

export interface PolaroidResult {
  skipped: boolean;
  cardType: CardType;
  publicImageDataUrl: string | null;
  personalDownloadUrl: string | null;
  privacyFallbackUsed: boolean;
}

interface Props {
  eventTitle: string;
  onNext: (result: PolaroidResult) => void;
}

const BRUSH_COLORS = [
  { color: "#dc2626", label: "聖誕紅" },
  { color: "#15803d", label: "聖誕綠" },
  { color: "#d97706", label: "星星金" },
  { color: "#2563eb", label: "冰雪藍" },
  { color: "#1f2937", label: "炭黑色" },
];

export function PolaroidStudio({ eventTitle, onNext }: Props) {
  const [mode, setMode] = useState<"character" | "photo" | "doodle">(
    "character"
  );
  const [charId, setCharId] = useState("angel");
  const [frameStyle, setFrameStyle] = useState<FrameStyle>("classic");
  const [caption, setCaption] = useState(POLAROID_CAPTIONS[0]);
  const [photoImg, setPhotoImg] = useState<
    HTMLImageElement | HTMLCanvasElement | null
  >(null);
  const [photoPublic, setPhotoPublic] = useState(true);
  const [stickers, setStickers] = useState<StickerItem[]>([]);
  const [selectedStickerIdx, setSelectedStickerIdx] = useState<number>(-1);
  const [brushColor, setBrushColor] = useState("#dc2626");
  const [doodleStrokes, setDoodleStrokes] = useState<DoodleStroke[]>([]);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const draggingIdxRef = useRef<number>(-1);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const drawingRef = useRef<boolean>(false);
  const stickerSeqRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Redraw Polaroid live preview whenever state changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawPolaroidOnCanvas(canvas, {
      mode,
      charId,
      photoImg,
      doodleStrokes,
      frameStyle,
      caption,
      stickers,
      eventTitle,
      selectedStickerIdx,
    });
  }, [
    mode,
    charId,
    photoImg,
    doodleStrokes,
    frameStyle,
    caption,
    stickers,
    eventTitle,
    selectedStickerIdx,
  ]);

  async function startCamera(nextFacing: "user" | "environment" = facingMode) {
    stopCamera();
    setNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: false,
      });
      streamRef.current = stream;
      setFacingMode(nextFacing);
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setNotice(
        "無法開啟即時相機（可能為瀏覽器未授權或 LINE 內建瀏覽器限制），請點「從相簿選照片」或切到「可愛角色／手指塗鴉」喔！"
      );
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const temp = document.createElement("canvas");
    temp.width = video.videoWidth;
    temp.height = video.videoHeight;
    const g = temp.getContext("2d");
    if (g) {
      if (facingMode === "user") {
        g.translate(temp.width, 0);
        g.scale(-1, 1);
      }
      g.drawImage(video, 0, 0);
    }
    setPhotoImg(temp);
    stopCamera();
    setNotice("📸 拍照完成！現在可以加上可愛貼紙，或一鍵存進手機。");
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setPhotoImg(img);
        setNotice("🖼️ 照片載入完成！可以拖曳貼紙裝飾或遮臉。");
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function addSticker(presetId: string) {
    const p = STICKER_PRESETS.find((s) => s.id === presetId);
    if (!p) return;
    stickerSeqRef.current += 1;
    const seq = stickerSeqRef.current;
    const offsetX = ((seq * 23) % 64) - 32;
    const offsetY = ((seq * 31) % 64) - 32;
    const next: StickerItem = {
      id: `${p.id}-${seq}`,
      text: p.text,
      isBadge: p.isBadge,
      x: 210 + offsetX,
      y: 195 + offsetY,
      size: p.isBadge ? 54 : 62,
    };
    setStickers((prev) => {
      const updated = [...prev, next];
      setSelectedStickerIdx(updated.length - 1);
      return updated;
    });
  }

  function scaleSticker(delta: number) {
    if (selectedStickerIdx < 0) return;
    setStickers((prev) =>
      prev.map((s, idx) =>
        idx === selectedStickerIdx
          ? { ...s, size: Math.max(28, Math.min(130, s.size + delta)) }
          : s
      )
    );
  }

  function deleteSticker() {
    if (selectedStickerIdx < 0) return;
    setStickers((prev) => prev.filter((_, idx) => idx !== selectedStickerIdx));
    setSelectedStickerIdx(-1);
  }

  // Pointer coordinates on 420x520 canvas
  function getCanvasPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const pos = getCanvasPos(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    // Hit-test stickers top-down
    for (let i = stickers.length - 1; i >= 0; i--) {
      const s = stickers[i];
      const rx = s.isBadge ? s.size * 1.3 : s.size * 0.65;
      const ry = s.size * 0.6;
      if (Math.abs(pos.x - s.x) <= rx && Math.abs(pos.y - s.y) <= ry) {
        setSelectedStickerIdx(i);
        draggingIdxRef.current = i;
        dragOffsetRef.current = { x: pos.x - s.x, y: pos.y - s.y };
        return;
      }
    }

    setSelectedStickerIdx(-1);

    if (
      mode === "doodle" &&
      pos.x >= 28 &&
      pos.x <= 392 &&
      pos.y >= 28 &&
      pos.y <= 392
    ) {
      drawingRef.current = true;
      setDoodleStrokes((prev) => [
        ...prev,
        { color: brushColor, points: [pos] },
      ]);
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (draggingIdxRef.current >= 0) {
      const pos = getCanvasPos(e);
      const targetIdx = draggingIdxRef.current;
      const nx = Math.max(40, Math.min(380, pos.x - dragOffsetRef.current.x));
      const ny = Math.max(40, Math.min(380, pos.y - dragOffsetRef.current.y));
      setStickers((prev) =>
        prev.map((s, idx) => (idx === targetIdx ? { ...s, x: nx, y: ny } : s))
      );
      return;
    }

    if (drawingRef.current && mode === "doodle") {
      const pos = getCanvasPos(e);
      setDoodleStrokes((prev) => {
        if (!prev.length) return prev;
        const copy = prev.slice();
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = {
          ...last,
          points: [...last.points, pos],
        };
        return copy;
      });
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    draggingIdxRef.current = -1;
    drawingRef.current = false;
  }

  function exportDataUrl(forPublicTree: boolean, format: "image/jpeg" | "image/png") {
    const useFallbackChar = forPublicTree && mode === "photo" && !photoPublic;
    return renderPolaroidDataUrl(
      {
        mode: useFallbackChar ? "character" : mode,
        charId,
        photoImg,
        doodleStrokes,
        frameStyle,
        caption,
        stickers: useFallbackChar
          ? stickers.filter((s) => !s.id.startsWith("mask"))
          : stickers,
        eventTitle,
      },
      format,
      0.8
    );
  }

  function handleDownload() {
    if (mode === "photo" && !photoImg) {
      setNotice("請先拍照或從相簿選一張照片，或切到「可愛角色／手指塗鴉」！");
      return;
    }
    const pngUrl = exportDataUrl(false, "image/png");
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `${eventTitle}_拍立得.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setNotice("💾 拍立得賀卡已存進手機！");
  }

  function handleProceed() {
    if (mode === "photo" && !photoImg) {
      setNotice(
        "你還沒拍照片喔！可以點「開啟相機 / 選照片」，或點右上角「跳過，10秒直接掛樹」！"
      );
      return;
    }
    stopCamera();
    const privacyFallback = mode === "photo" && !photoPublic;
    const personalDownloadUrl = exportDataUrl(false, "image/png");
    const publicImageDataUrl = exportDataUrl(true, "image/jpeg");

    onNext({
      skipped: false,
      cardType: privacyFallback ? "character" : mode,
      publicImageDataUrl,
      personalDownloadUrl,
      privacyFallbackUsed: privacyFallback,
    });
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-base text-slate-900">
          Step 1｜製作聖誕拍立得
        </h2>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onNext({
              skipped: true,
              cardType: "blessing",
              publicImageDataUrl: null,
              personalDownloadUrl: null,
              privacyFallbackUsed: false,
            });
          }}
          className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
        >
          跳過，10秒直接掛樹 →
        </button>
      </div>

      <p className="text-xs text-slate-500 -mt-1.5">
        拍照不是必需的！不想露臉也能選可愛角色或手指塗鴉，一樣有專屬拍立得賀卡 🎁
      </p>

      {/* 3 Equal Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
        {(
          [
            { id: "character", label: "🎨 可愛角色" },
            { id: "photo", label: "📸 拍一張照" },
            { id: "doodle", label: "✏️ 手指塗鴉" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              if (tab.id !== "photo") stopCamera();
              setMode(tab.id);
              setNotice(null);
            }}
            className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              mode === tab.id
                ? "bg-red-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Mode 1: Character Picker */}
      {mode === "character" && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600">
            挑一個代表你的聖誕小角色（免拍照）：
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {CHARACTERS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setCharId(ch.id)}
                className={`p-1.5 rounded-xl border text-center transition cursor-pointer ${
                  charId === ch.id
                    ? "border-red-600 bg-red-50 scale-105"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <div className="text-2xl leading-none">{ch.emoji}</div>
                <div className="text-[11px] font-semibold mt-1 truncate">
                  {ch.name.slice(0, 3)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mode 2: Photo + Privacy Toggle */}
      {mode === "photo" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => startCamera(facingMode)}
              className="py-2 px-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              開啟相機
            </button>
            <label className="py-2 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition">
              <ImagePlus className="w-4 h-4" />
              從相簿選照片
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
          </div>

          {cameraOpen && (
            <div className="space-y-2 p-2 rounded-2xl bg-slate-900">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full rounded-xl bg-black aspect-square object-cover ${
                  facingMode === "user" ? "-scale-x-100" : ""
                }`}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  📸 喀擦！拍下這張
                </button>
                <button
                  type="button"
                  onClick={() =>
                    startCamera(facingMode === "user" ? "environment" : "user")
                  }
                  className="px-3 py-2 rounded-xl bg-slate-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  title="切換前後鏡頭"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  鏡頭
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs cursor-pointer"
                >
                  取消
                </button>
              </div>
            </div>
          )}

          {/* Privacy Toggle */}
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={photoPublic}
              onChange={(e) => setPhotoPublic(e.target.checked)}
              className="mt-0.5 accent-emerald-600 w-4 h-4"
            />
            <div>
              <div className="font-bold text-slate-800">
                同步將真人拍立得顯示在聖誕樹吊飾裡
              </div>
              <div className="text-slate-500 mt-0.5 leading-relaxed">
                {photoPublic
                  ? "拍立得可存自己手機，也會掛上頌主堂聖誕樹讓大家一起欣賞祝福。"
                  : "🔒 安心隱私模式：真人拍立得僅供你存手機，聖誕樹上會自動換成可愛角色卡片！"}
              </div>
            </div>
          </label>
        </div>
      )}

      {/* Mode 3: Doodle Tools */}
      {mode === "doodle" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 font-semibold">畫筆：</span>
              {BRUSH_COLORS.map((b) => (
                <button
                  key={b.color}
                  type="button"
                  onClick={() => setBrushColor(b.color)}
                  style={{ backgroundColor: b.color }}
                  className={`w-6 h-6 rounded-full transition cursor-pointer ${
                    brushColor === b.color
                      ? "ring-2 ring-offset-2 ring-slate-900 scale-110"
                      : ""
                  }`}
                  title={b.label}
                  aria-label={b.label}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDoodleStrokes([])}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              清除重畫
            </button>
          </div>
          <div className="text-xs text-slate-500">
            👇 直接用手指或滑鼠在下方拍立得畫框裡塗鴉！
          </div>
        </div>
      )}

      {notice && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
          {notice}
        </div>
      )}

      {/* Polaroid Live Canvas */}
      <div className="flex flex-col items-center">
        <div className="relative w-full max-w-[300px] shadow-xl rounded-xl overflow-hidden border border-slate-200 bg-white">
          <canvas
            ref={canvasRef}
            width={420}
            height={520}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-auto block touch-none select-none cursor-crosshair"
          />
        </div>

        {selectedStickerIdx >= 0 && (
          <div className="mt-2 flex items-center gap-1.5 text-xs bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
            <span className="text-slate-600 font-medium">已選貼紙：</span>
            <button
              type="button"
              onClick={() => scaleSticker(-8)}
              className="px-2 py-0.5 rounded bg-white border border-slate-300 font-bold cursor-pointer"
            >
              －
            </button>
            <button
              type="button"
              onClick={() => scaleSticker(8)}
              className="px-2 py-0.5 rounded bg-white border border-slate-300 font-bold cursor-pointer"
            >
              ＋
            </button>
            <button
              type="button"
              onClick={deleteSticker}
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-red-600 text-white font-semibold cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              刪除
            </button>
          </div>
        )}
      </div>

      {/* Frame & Caption */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <div className="font-semibold text-slate-600 mb-1">相框風格</div>
          <div className="flex gap-1">
            {(
              [
                { id: "classic", label: "雪白金" },
                { id: "red", label: "聖誕紅" },
                { id: "starry", label: "星空藍" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFrameStyle(f.id)}
                className={`flex-1 py-1.5 rounded-lg border text-xs transition cursor-pointer ${
                  frameStyle === f.id
                    ? "border-2 border-emerald-600 bg-emerald-50 font-bold text-emerald-900"
                    : "border-slate-200 bg-slate-50 font-semibold text-slate-700"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="font-semibold text-slate-600 mb-1">底部小語</div>
          <select
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full py-1.5 px-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
          >
            {POLAROID_CAPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stickers Tray */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600">
            點貼紙加到拍立得（可拖曳移動／遮臉）：
          </span>
          {stickers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setStickers([]);
                setSelectedStickerIdx(-1);
              }}
              className="text-slate-500 hover:underline cursor-pointer"
            >
              清空貼紙
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STICKER_PRESETS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => addSticker(s.id)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:border-red-400 border border-slate-200 text-xs font-semibold text-slate-800 transition cursor-pointer"
            >
              {s.isBadge ? `✨ ${s.label}` : `${s.text} ${s.label}`}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Action Buttons */}
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
        >
          <Download className="w-4 h-4" />
          存進手機
        </button>
        <button
          type="button"
          onClick={handleProceed}
          className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow transition cursor-pointer"
        >
          下一步：掛上聖誕樹 🎄 →
        </button>
      </div>
    </div>
  );
}
