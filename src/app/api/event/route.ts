import { NextResponse, type NextRequest } from "next/server";
import {
  getEventSettings,
  getVisibleOrnamentCount,
  getVisibleOrnaments,
  isDatabaseConfigured,
} from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * 100+ 併發抗壓關鍵設計：
 * 1. 加上 Vercel Edge CDN 3 秒共用快取（s-maxage=3, stale-while-revalidate=5）
 *    無論 100 / 300 / 500 台裝置同時在線輪詢，每 3 秒最多只查一次 Neon 資料庫！
 * 2. 支援 ?lite=1 極簡模式：會友在拍照頁時只回傳狀態與總顆數（< 250 bytes），省下 99% 流量！
 */
const EDGE_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, s-maxage=3, stale-while-revalidate=5",
  "CDN-Cache-Control": "public, s-maxage=3, stale-while-revalidate=5",
};

export async function GET(req: NextRequest) {
  try {
    const isLite = req.nextUrl.searchParams.get("lite") === "1";
    const configured = isDatabaseConfigured();

    if (isLite) {
      const [settings, ornamentCount] = await Promise.all([
        getEventSettings(),
        getVisibleOrnamentCount(),
      ]);
      return NextResponse.json(
        { configured, settings, ornamentCount },
        { headers: EDGE_CACHE_HEADERS }
      );
    }

    const [settings, ornaments] = await Promise.all([
      getEventSettings(),
      getVisibleOrnaments(),
    ]);

    return NextResponse.json(
      { configured, settings, ornaments, ornamentCount: ornaments.length },
      { headers: EDGE_CACHE_HEADERS }
    );
  } catch (err) {
    console.error("[GET /api/event]", err);
    return NextResponse.json(
      { error: "讀取活動資料失敗，請檢查資料庫連線設定。" },
      { status: 500 }
    );
  }
}
