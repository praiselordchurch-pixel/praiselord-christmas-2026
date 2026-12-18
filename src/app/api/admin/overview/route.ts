import { NextResponse, type NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  getAllOrnamentsAdmin,
  getEventSettings,
  isDatabaseConfigured,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "請先輸入同工密碼登入" }, { status: 401 });
  }

  try {
    const configured = isDatabaseConfigured();
    const [settings, ornaments] = await Promise.all([
      getEventSettings(),
      getAllOrnamentsAdmin(),
    ]);

    return NextResponse.json(
      { configured, settings, ornaments },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/admin/overview]", err);
    return NextResponse.json(
      { error: "讀取管理後台資料失敗" },
      { status: 500 }
    );
  }
}
