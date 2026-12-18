import { NextResponse, type NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { isDatabaseConfigured, updateEventSettings } from "@/lib/db";
import type { EventStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "未授權的操作" }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "尚未設定 Neon 資料庫（DATABASE_URL）" },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      status?: string;
      event_title?: string;
      ended_message?: string;
      enable_gift_voucher?: boolean;
    };

    const status: EventStatus | undefined =
      body.status === "active" || body.status === "ended"
        ? body.status
        : undefined;

    const updated = await updateEventSettings({
      status,
      event_title:
        typeof body.event_title === "string"
          ? body.event_title.slice(0, 40)
          : undefined,
      ended_message:
        typeof body.ended_message === "string"
          ? body.ended_message.slice(0, 140)
          : undefined,
      enable_gift_voucher:
        typeof body.enable_gift_voucher === "boolean"
          ? body.enable_gift_voucher
          : undefined,
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/settings]", err);
    return NextResponse.json({ error: "更新活動設定失敗" }, { status: 500 });
  }
}
