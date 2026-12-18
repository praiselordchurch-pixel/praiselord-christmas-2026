/* eslint-disable @next/next/no-img-element */
"use client";

import { X } from "lucide-react";
import { getOrnamentMeta, type OrnamentRecord } from "@/lib/types";

interface Props {
  ornament: OrnamentRecord | null;
  eventTitle: string;
  onClose: () => void;
}

export function OrnamentDetailModal({ ornament, eventTitle, onClose }: Props) {
  if (!ornament) return null;
  const meta = getOrnamentMeta(ornament.ornament_type);
  const sourceLabel = ornament.source === "kiosk" ? "📟 現場平板" : "📱 現場手機";
  const cardLabel =
    ornament.card_type === "photo"
      ? "真人拍立得"
      : ornament.card_type === "doodle"
        ? "手繪塗鴉拍立得"
        : ornament.card_type === "character"
          ? "可愛角色拍立得"
          : "溫馨純祝福卡";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white text-slate-900 border border-slate-200 rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-3.5 relative max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition"
          aria-label="關閉視窗"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 pr-8">
          <span
            className="w-10 h-10 rounded-full flex items-center justify-center text-2xl border-2 shrink-0"
            style={{ backgroundColor: meta.bg, borderColor: meta.ring }}
          >
            {meta.emoji}
          </span>
          <div className="min-w-0">
            <div className="font-extrabold text-base truncate">
              {ornament.nickname}
            </div>
            <div className="text-xs text-slate-500">
              第 {ornament.serial_number} 位平安天使 · {sourceLabel} · {cardLabel}
            </div>
          </div>
        </div>

        {/* Polaroid photo or blessing card */}
        <div className="flex justify-center">
          {ornament.photo_url ? (
            <img
              src={ornament.photo_url}
              alt={`${ornament.nickname} 的聖誕拍立得`}
              className="w-64 max-w-full rounded-xl shadow-lg border border-slate-200"
            />
          ) : (
            <div className="w-64 rounded-2xl p-6 text-center bg-gradient-to-br from-emerald-800 to-red-800 text-white shadow-lg border-4 border-amber-200/80 space-y-2">
              <div className="text-6xl">{meta.emoji}</div>
              <div className="text-sm font-bold text-amber-200">
                {eventTitle}
              </div>
              <div className="text-xs text-white/85">✨ 聖誕祝福小卡 ✨</div>
            </div>
          )}
        </div>

        {/* Blessing text */}
        <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/70">
          <div className="text-xs font-bold text-emerald-700 mb-1">
            💌 聖誕祝福與禱告
          </div>
          <p className="text-sm font-medium text-slate-800 leading-relaxed break-words">
            {ornament.wish_text}
          </p>
        </div>
      </div>
    </div>
  );
}
