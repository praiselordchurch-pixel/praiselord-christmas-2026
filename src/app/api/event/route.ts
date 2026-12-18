import { NextResponse } from "next/server";
import {
  getEventSettings,
  getVisibleOrnaments,
  isDatabaseConfigured,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const configured = isDatabaseConfigured();
    const [settings, ornaments] = await Promise.all([
      getEventSettings(),
      getVisibleOrnaments(),
    ]);

    return NextResponse.json(
      { configured, settings, ornaments },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/event]", err);
    return NextResponse.json(
      { error: "讀取活動資料失敗，請檢查資料庫連線設定。" },
      { status: 500 }
    );
  }
}
