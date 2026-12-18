import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured, redeemOrnament } from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "資料庫尚未設定" }, { status: 503 });
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "無效的兌換券編號" }, { status: 400 });
  }

  try {
    const ok = await redeemOrnament(id);
    if (!ok) {
      return NextResponse.json({ error: "找不到此兌換券" }, { status: 404 });
    }
    return NextResponse.json({ redeemed: true });
  } catch (err) {
    console.error("[POST /api/ornaments/[id]/redeem]", err);
    return NextResponse.json({ error: "核銷失敗，請重試" }, { status: 500 });
  }
}
