import { NextResponse, type NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { isDatabaseConfigured, resetAllOrnaments } from "@/lib/db";

export async function POST(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "未授權的操作" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "資料庫尚未設定" }, { status: 503 });
  }

  try {
    const body = (await req.json()) as { confirmText?: string };
    if ((body.confirmText || "").trim() !== "歸零") {
      return NextResponse.json(
        { error: "請輸入「歸零」兩字以確認清空所有測試吊飾。" },
        { status: 400 }
      );
    }

    await resetAllOrnaments();
    return NextResponse.json({ reset: true });
  } catch (err) {
    console.error("[POST /api/admin/reset]", err);
    return NextResponse.json({ error: "彩排歸零失敗" }, { status: 500 });
  }
}
