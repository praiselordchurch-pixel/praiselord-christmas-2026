"use client";

import { useState, useSyncExternalStore } from "react";
import { AlertTriangle, X } from "lucide-react";

const emptySubscribe = () => () => {};

/**
 * 台灣教會現場防雷：偵測會友或新朋友是否用 LINE 內建瀏覽器掃碼開啟，友善提示可改用 Safari/Chrome 或直接從相簿選照
 */
export function LineBrowserBanner() {
  const isLine = useSyncExternalStore(
    emptySubscribe,
    () => typeof navigator !== "undefined" && /Line\//i.test(navigator.userAgent),
    () => false
  );
  const [dismissed, setDismissed] = useState(false);

  if (!isLine || dismissed) return null;

  return (
    <div className="mb-3 rounded-2xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2.5 shadow-sm">
      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
      <div className="flex-1 leading-relaxed">
        <span className="font-bold">小提醒：</span>
        你目前使用 LINE 內建瀏覽器，如果按「開啟相機」沒反應，可以點右上角選單改用{" "}
        <span className="font-bold">Safari / Chrome 開啟</span>，或直接使用{" "}
        <span className="font-bold">「從相簿選照片／可愛角色／塗鴉」</span>喔！
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="p-1 rounded-lg hover:bg-amber-200/60 text-amber-700"
        aria-label="關閉提醒"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
