export type EventStatus = "active" | "ended";

export type OrnamentType =
  | "star"
  | "gingerbread"
  | "reindeer"
  | "gift"
  | "snowman";

export type CardType = "photo" | "character" | "doodle" | "blessing";

export type FrameStyle = "classic" | "red" | "starry";

export type SourceType = "mobile" | "kiosk";

export interface EventSettings {
  id: number;
  status: EventStatus;
  event_title: string;
  ended_message: string;
  enable_gift_voucher: boolean;
  updated_at: string;
}

export interface OrnamentRecord {
  id: string;
  serial_number: number;
  ornament_type: OrnamentType;
  nickname: string;
  wish_text: string;
  card_type: CardType;
  photo_url: string | null;
  photo_path?: string | null;
  source: SourceType;
  is_visible: boolean;
  is_redeemed: boolean;
  redeemed_at: string | null;
  created_at: string;
}

export interface StickerItem {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  isBadge?: boolean;
}

export interface DoodleStroke {
  color: string;
  points: { x: number; y: number }[];
}

export const DEFAULT_EVENT_SETTINGS: EventSettings = {
  id: 1,
  status: "active",
  event_title: "頌主聖誕2026",
  ended_message:
    "感謝每一位來到頌主堂的大小朋友與弟兄姊妹！願以馬內利的平安與祝福常伴你我 ✨",
  enable_gift_voucher: false,
  updated_at: new Date().toISOString(),
};

export const ORNAMENT_TYPES: {
  id: OrnamentType;
  emoji: string;
  label: string;
  bg: string;
  ring: string;
}[] = [
  { id: "star", emoji: "⭐", label: "伯利恆之星", bg: "#fef08a", ring: "#eab308" },
  {
    id: "gingerbread",
    emoji: "🍪",
    label: "薑餅人",
    bg: "#fed7aa",
    ring: "#ea580c",
  },
  { id: "reindeer", emoji: "🦌", label: "麋鹿", bg: "#fecaca", ring: "#dc2626" },
  { id: "gift", emoji: "🎁", label: "恩典禮物", bg: "#bbf7d0", ring: "#16a34a" },
  { id: "snowman", emoji: "⛄", label: "雪人", bg: "#bae6fd", ring: "#0284c7" },
];

export const CHARACTERS: {
  id: string;
  emoji: string;
  name: string;
  bg1: string;
  bg2: string;
  accent: string;
}[] = [
  {
    id: "angel",
    emoji: "👼",
    name: "報佳音天使",
    bg1: "#92400e",
    bg2: "#d97706",
    accent: "#fef3c7",
  },
  {
    id: "santa",
    emoji: "🎅",
    name: "聖誕老人",
    bg1: "#991b1b",
    bg2: "#dc2626",
    accent: "#fde047",
  },
  {
    id: "reindeer",
    emoji: "🦌",
    name: "微笑麋鹿",
    bg1: "#065f46",
    bg2: "#059669",
    accent: "#fcd34d",
  },
  {
    id: "snowman",
    emoji: "⛄",
    name: "圍巾雪人",
    bg1: "#1e3a8a",
    bg2: "#0284c7",
    accent: "#e0f2fe",
  },
  {
    id: "ginger",
    emoji: "🍪",
    name: "薑餅人",
    bg1: "#78350f",
    bg2: "#b45309",
    accent: "#fef3c7",
  },
  {
    id: "penguin",
    emoji: "🐧",
    name: "聖誕企鵝",
    bg1: "#312e81",
    bg2: "#4f46e5",
    accent: "#c7d2fe",
  },
];

export const STICKER_PRESETS: {
  id: string;
  text: string;
  label: string;
  isBadge?: boolean;
}[] = [
  { id: "emmanuel", text: "✨以馬內利✨", label: "以馬內利", isBadge: true },
  { id: "peace", text: "❤️平安喜樂❤️", label: "平安喜樂", isBadge: true },
  { id: "angel", text: "👼", label: "小天使" },
  { id: "star", text: "🌟", label: "伯利恆之星" },
  { id: "tree", text: "🎄", label: "聖誕樹" },
  { id: "gift", text: "🎁", label: "禮物" },
  { id: "snow", text: "⛄", label: "雪人" },
  { id: "mask", text: "🕶️", label: "遮臉墨鏡" },
];

export const PRESET_WISHES: string[] = [
  "聖誕快樂！願主賜你平安喜樂 🎄",
  "以馬內利，上帝與我們同在 ✨",
  "願上帝賜福全家健康蒙恩 ❤️",
  "願新的一年主恩滿溢、凡事興盛 🌟",
  "祝福頌主堂每個人都幸福喜樂 🎁",
];

export const POLAROID_CAPTIONS: string[] = [
  "Merry Christmas 🎄",
  "以馬內利・平安喜樂 ✨",
  "願上帝賜福你 ❤️",
  "Joy to the World 🌟",
];

/**
 * 產生覆蓋整棵三層聖誕樹輪廓的 360+ 個防重疊座標，並以「最遠點均勻排序」排列：
 * - 前 20～30 顆會均勻散落在整棵樹，不會全擠在樹頂
 * - 掛滿 300～360 顆時剛好填滿整棵樹，且每顆編號位置固定不會亂跳
 */
function buildTreeSlots(): { x: number; y: number }[] {
  const candidates: { x: number; y: number }[] = [];

  // 依照 SVG 三層聖誕樹寬度函式（單位：百分比 0~100）
  const maxHalfWidthAtY = (y: number): number => {
    // Tier 1: y 14% -> 38% (halfWidth 2% -> 18%)
    // Tier 2: y 28% -> 59% (halfWidth 6% -> 26%)
    // Tier 3: y 44% -> 85% (halfWidth 10% -> 36%)
    let hw = 0;
    if (y >= 15 && y <= 38) {
      hw = Math.max(hw, 2 + ((y - 15) / 23) * 16);
    }
    if (y >= 28 && y <= 59) {
      hw = Math.max(hw, 6 + ((y - 28) / 31) * 20);
    }
    if (y >= 44 && y <= 85) {
      hw = Math.max(hw, 10 + ((y - 44) / 41) * 26);
    }
    return Math.max(0, hw - 1.4); // 內縮避免貼邊突出
  };

  const dy = 2.65;
  const dx = 3.05;
  let rowIdx = 0;

  for (let y = 17.5; y <= 84.5; y += dy) {
    const hw = maxHalfWidthAtY(y);
    if (hw < 1.5) continue;
    const count = Math.max(1, Math.floor((hw * 2) / dx) + 1);
    const stagger = rowIdx % 2 === 1 ? dx * 0.25 : 0;

    if (count === 1) {
      candidates.push({ x: 50, y: Number(y.toFixed(2)) });
    } else {
      const span = Math.min(hw * 2, (count - 1) * dx);
      const startX = 50 - span / 2;
      for (let i = 0; i < count; i++) {
        const rawX = startX + (span * i) / (count - 1) + (i > 0 && i < count - 1 ? stagger * 0.35 : 0);
        const clampedX = Math.max(50 - hw, Math.min(50 + hw, rawX));
        candidates.push({
          x: Number(clampedX.toFixed(2)),
          y: Number(y.toFixed(2)),
        });
      }
    }
    rowIdx += 1;
  }

  if (candidates.length === 0) return [{ x: 50, y: 50 }];

  // 貪婪最遠點均勻排序（Farthest-Point Sampling）：讓任意數量都均勻美觀
  const ordered: { x: number; y: number }[] = [];
  const used = new Uint8Array(candidates.length);
  const minDistSq = new Float64Array(candidates.length).fill(Infinity);

  // 第 1 顆放在樹中上黃金視覺焦點
  let firstIdx = 0;
  let bestStart = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const d = (candidates[i].x - 50) ** 2 + (candidates[i].y - 38) ** 2;
    if (d < bestStart) {
      bestStart = d;
      firstIdx = i;
    }
  }

  let currentIdx = firstIdx;
  for (let step = 0; step < candidates.length; step++) {
    used[currentIdx] = 1;
    const cur = candidates[currentIdx];
    ordered.push(cur);

    let nextIdx = -1;
    let maxMinDist = -1;
    for (let i = 0; i < candidates.length; i++) {
      if (used[i]) continue;
      const dxVal = candidates[i].x - cur.x;
      const dyVal = (candidates[i].y - cur.y) * 1.1; // 配合 10:11 畫面比例
      const dSq = dxVal * dxVal + dyVal * dyVal;
      if (dSq < minDistSq[i]) {
        minDistSq[i] = dSq;
      }
      if (minDistSq[i] > maxMinDist) {
        maxMinDist = minDistSq[i];
        nextIdx = i;
      }
    }
    if (nextIdx === -1) break;
    currentIdx = nextIdx;
  }

  return ordered;
}

export const TREE_SLOTS: { x: number; y: number }[] = buildTreeSlots();

export function getTreeSlot(index: number): { x: number; y: number } {
  const base = TREE_SLOTS[index % TREE_SLOTS.length];
  if (index < TREE_SLOTS.length) return base;
  // 若超過 360 顆，使用黃金角微調偏移，仍可繼續掛上不重疊消失
  const overflow = Math.floor(index / TREE_SLOTS.length);
  const angle = index * 2.39996;
  const radius = Math.min(2.2, 0.9 * overflow);
  return {
    x: Number(Math.max(14, Math.min(86, base.x + Math.cos(angle) * radius)).toFixed(2)),
    y: Number(Math.max(16, Math.min(85, base.y + Math.sin(angle) * radius)).toFixed(2)),
  };
}

export function getOrnamentMeta(type: string) {
  return ORNAMENT_TYPES.find((o) => o.id === type) ?? ORNAMENT_TYPES[0];
}
