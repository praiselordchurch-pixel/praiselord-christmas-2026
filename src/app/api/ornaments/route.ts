import { NextResponse, type NextRequest } from "next/server";
import { sanitizeCampusText } from "@/lib/auth";
import {
  createOrnamentWithPhoto,
  getEventSettings,
  isDatabaseConfigured,
} from "@/lib/db";
import type { CardType, OrnamentType, SourceType } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_ORNAMENTS: OrnamentType[] = [
  "star",
  "gingerbread",
  "reindeer",
  "gift",
  "snowman",
];
const VALID_CARDS: CardType[] = ["photo", "character", "doodle", "blessing"];
const VALID_SOURCES: SourceType[] = ["mobile", "kiosk"];

const DATA_URL_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
const MAX_BASE64_LENGTH = 1_600_000; // ~1.2MB

export async function POST(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "尚未設定 Neon 資料庫（DATABASE_URL），請先依 SETUP_GUIDE.md 完成設定。" },
      { status: 503 }
    );
  }

  try {
    // 伺服器端嚴格檢查：活動若已結束，拒絕任何新拍照或掛吊飾寫入
    const settings = await getEventSettings();
    if (settings.status === "ended") {
      return NextResponse.json(
        {
          error: "活動已圓滿結束！目前為聖誕回憶樹模式，已關閉拍照與掛吊飾功能。",
          status: "ended",
        },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      ornamentType?: string;
      nickname?: string;
      wishText?: string;
      cardType?: string;
      source?: string;
      isRedeemed?: boolean;
      imageDataUrl?: string | null;
    };

    const ornamentType: OrnamentType = VALID_ORNAMENTS.includes(
      body.ornamentType as OrnamentType
    )
      ? (body.ornamentType as OrnamentType)
      : "star";

    const cardType: CardType = VALID_CARDS.includes(body.cardType as CardType)
      ? (body.cardType as CardType)
      : "blessing";

    const source: SourceType = VALID_SOURCES.includes(body.source as SourceType)
      ? (body.source as SourceType)
      : "mobile";

    const nickname =
      sanitizeCampusText(body.nickname || "", 16) || "平安天使";
    const wishText =
      sanitizeCampusText(body.wishText || "", 80) || "聖誕快樂！願主賜你平安喜樂 🎄";

    let photoMimeType: string | null = null;
    let photoBase64: string | null = null;

    if (body.imageDataUrl && typeof body.imageDataUrl === "string") {
      if (body.imageDataUrl.length > MAX_BASE64_LENGTH) {
        return NextResponse.json(
          { error: "圖片檔案過大，請重新合成後再試一次。" },
          { status: 413 }
        );
      }
      const match = DATA_URL_RE.exec(body.imageDataUrl);
      if (!match) {
        return NextResponse.json(
          { error: "不支援的圖片格式，僅支援 JPEG / PNG / WebP。" },
          { status: 400 }
        );
      }
      photoMimeType = match[1];
      photoBase64 = match[2];
    }

    const created = await createOrnamentWithPhoto({
      ornamentType,
      nickname,
      wishText,
      cardType: photoBase64 ? cardType : "blessing",
      source,
      isRedeemed: Boolean(body.isRedeemed),
      photoMimeType,
      photoBase64,
    });

    return NextResponse.json({ ornament: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/ornaments]", err);
    return NextResponse.json(
      { error: "掛上吊飾時發生錯誤，請稍後再試。" },
      { status: 500 }
    );
  }
}
