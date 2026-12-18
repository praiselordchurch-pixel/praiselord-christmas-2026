import {
  CHARACTERS,
  type DoodleStroke,
  type FrameStyle,
  type StickerItem,
} from "./types";

export interface PolaroidDrawOptions {
  mode: "character" | "photo" | "doodle";
  charId: string;
  photoImg: HTMLImageElement | HTMLCanvasElement | null;
  doodleStrokes: DoodleStroke[];
  frameStyle: FrameStyle;
  caption: string;
  stickers: StickerItem[];
  eventTitle: string;
  selectedStickerIdx?: number;
}

export function drawPolaroidOnCanvas(
  canvas: HTMLCanvasElement,
  opts: PolaroidDrawOptions
) {
  const g = canvas.getContext("2d");
  if (!g) return;

  const W = canvas.width;
  const H = canvas.height;
  const pad = 28;
  const boxW = W - pad * 2;
  const boxH = 364;

  // 1. Frame background
  if (opts.frameStyle === "red") {
    const fg = g.createLinearGradient(0, 0, W, H);
    fg.addColorStop(0, "#b91c1c");
    fg.addColorStop(1, "#7f1d1d");
    g.fillStyle = fg;
  } else if (opts.frameStyle === "starry") {
    const fg = g.createLinearGradient(0, 0, W, H);
    fg.addColorStop(0, "#0f172a");
    fg.addColorStop(1, "#1e3a5f");
    g.fillStyle = fg;
  } else {
    g.fillStyle = "#fffdf9";
  }
  g.fillRect(0, 0, W, H);

  // Decorative inner border
  g.strokeStyle =
    opts.frameStyle === "classic" ? "#e5d5b5" : "rgba(253,224,71,0.5)";
  g.lineWidth = 3;
  g.strokeRect(10, 10, W - 20, H - 20);

  // 2. Photo Window Clip
  g.save();
  g.beginPath();
  g.roundRect(pad, pad, boxW, boxH, 10);
  g.clip();

  if (opts.mode === "character") {
    const ch = CHARACTERS.find((x) => x.id === opts.charId) ?? CHARACTERS[0];
    const cg = g.createLinearGradient(pad, pad, pad + boxW, pad + boxH);
    cg.addColorStop(0, ch.bg1);
    cg.addColorStop(1, ch.bg2);
    g.fillStyle = cg;
    g.fillRect(pad, pad, boxW, boxH);

    // Decorative snow dots
    g.fillStyle = "rgba(255,255,255,0.28)";
    for (let i = 0; i < 24; i++) {
      const sx = pad + ((i * 53 + 17) % boxW);
      const sy = pad + ((i * 37 + 23) % boxH);
      g.beginPath();
      g.arc(sx, sy, (i % 3) + 2, 0, Math.PI * 2);
      g.fill();
    }

    // Soft halo behind character
    g.fillStyle = "rgba(255,255,255,0.16)";
    g.beginPath();
    g.arc(W / 2, pad + boxH * 0.48, 102, 0, Math.PI * 2);
    g.fill();

    g.font = "144px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(ch.emoji, W / 2, pad + boxH * 0.49);

    g.fillStyle = ch.accent;
    g.font = "bold 20px sans-serif";
    g.fillText(`★ ${ch.name} 陪你過聖誕 ★`, W / 2, pad + boxH - 30);
  } else if (opts.mode === "photo") {
    if (opts.photoImg) {
      const iw = opts.photoImg.width;
      const ih = opts.photoImg.height;
      const scale = Math.max(boxW / iw, boxH / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      g.drawImage(
        opts.photoImg,
        pad + (boxW - dw) / 2,
        pad + (boxH - dh) / 2,
        dw,
        dh
      );
    } else {
      g.fillStyle = "#1e293b";
      g.fillRect(pad, pad, boxW, boxH);
      g.fillStyle = "#94a3b8";
      g.font = "64px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("📸", W / 2, pad + boxH * 0.42);
      g.font = "bold 18px sans-serif";
      g.fillStyle = "#e2e8f0";
      g.fillText("請點上方「開啟相機 / 選照片」", W / 2, pad + boxH * 0.62);
      g.font = "14px sans-serif";
      g.fillStyle = "#cbd5e1";
      g.fillText("不想拍照也可切到「可愛角色 / 手指塗鴉」", W / 2, pad + boxH * 0.72);
    }
  } else if (opts.mode === "doodle") {
    g.fillStyle = "#fffdf5";
    g.fillRect(pad, pad, boxW, boxH);
    g.fillStyle = "#f1e8d6";
    for (let gx = pad + 24; gx < pad + boxW; gx += 28) {
      for (let gy = pad + 24; gy < pad + boxH; gy += 28) {
        g.beginPath();
        g.arc(gx, gy, 1.5, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (!opts.doodleStrokes.length) {
      g.fillStyle = "#94a3b8";
      g.font = "bold 19px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("✏️ 用手指在這裡畫出你的聖誕節！", W / 2, pad + boxH / 2);
    } else {
      for (const st of opts.doodleStrokes) {
        if (st.points.length < 2) continue;
        g.strokeStyle = st.color;
        g.lineWidth = 8;
        g.lineCap = "round";
        g.lineJoin = "round";
        g.beginPath();
        g.moveTo(st.points[0].x, st.points[0].y);
        for (let i = 1; i < st.points.length; i++) {
          g.lineTo(st.points[i].x, st.points[i].y);
        }
        g.stroke();
      }
    }
  }

  // 3. Stickers layer
  opts.stickers.forEach((s, idx) => {
    g.save();
    if (s.isBadge) {
      g.font = `bold ${Math.round(s.size * 0.42)}px sans-serif`;
      const tw = g.measureText(s.text).width + 26;
      const th = Math.round(s.size * 0.78);
      g.fillStyle = "rgba(185, 28, 28, 0.92)";
      g.beginPath();
      g.roundRect(s.x - tw / 2, s.y - th / 2, tw, th, 999);
      g.fill();
      g.strokeStyle = "#fde047";
      g.lineWidth = 2.5;
      g.stroke();
      g.fillStyle = "#fef9c3";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(s.text, s.x, s.y + 1);
    } else {
      g.font = `${s.size}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(s.text, s.x, s.y);
    }

    if (
      typeof opts.selectedStickerIdx === "number" &&
      idx === opts.selectedStickerIdx
    ) {
      g.strokeStyle = "#38bdf8";
      g.lineWidth = 2;
      g.setLineDash([5, 4]);
      const r = s.isBadge ? s.size * 1.3 : s.size * 0.65;
      g.strokeRect(s.x - r, s.y - s.size * 0.55, r * 2, s.size * 1.1);
    }
    g.restore();
  });

  g.restore();

  // Inner photo border
  g.strokeStyle = "rgba(0,0,0,0.08)";
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(pad, pad, boxW, boxH, 10);
  g.stroke();

  // 4. Footer caption
  const textMain = opts.frameStyle === "classic" ? "#1f2937" : "#fef9c3";
  const textSub = opts.frameStyle === "classic" ? "#b91c1c" : "#fde047";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = textMain;
  g.font = "bold 21px sans-serif";
  g.fillText(opts.eventTitle, W / 2, 434);
  g.fillStyle = textSub;
  g.font = "bold 17px sans-serif";
  g.fillText(opts.caption, W / 2, 472);
}

/**
 * 產出輕量壓縮 JPEG DataURL（約 45～80 KB），讓教會現場 4G 上傳秒速完成並大幅節省 Neon 空間
 */
export function renderPolaroidDataUrl(
  opts: Omit<PolaroidDrawOptions, "selectedStickerIdx">,
  format: "image/jpeg" | "image/png" = "image/jpeg",
  quality = 0.8
): string {
  const c = document.createElement("canvas");
  c.width = 420;
  c.height = 520;
  drawPolaroidOnCanvas(c, { ...opts, selectedStickerIdx: -1 });
  return c.toDataURL(format, quality);
}
