import { NextResponse, type NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  deleteOrnamentAdmin,
  isDatabaseConfigured,
  updateOrnamentAdmin,
} from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "未授權的操作" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "資料庫尚未設定" }, { status: 503 });
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "無效的吊飾編號" }, { status: 400 });
  }

  try {
    const body = (await req.json()) as {
      is_visible?: boolean;
      is_redeemed?: boolean;
    };
    const updated = await updateOrnamentAdmin(id, {
      is_visible:
        typeof body.is_visible === "boolean" ? body.is_visible : undefined,
      is_redeemed:
        typeof body.is_redeemed === "boolean" ? body.is_redeemed : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: "找不到該吊飾" }, { status: 404 });
    }
    return NextResponse.json({ ornament: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/ornaments/[id]]", err);
    return NextResponse.json({ error: "更新吊飾狀態失敗" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "未授權的操作" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "資料庫尚未設定" }, { status: 503 });
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "無效的吊飾編號" }, { status: 400 });
  }

  try {
    const deleted = await deleteOrnamentAdmin(id);
    if (!deleted) {
      return NextResponse.json({ error: "找不到該吊飾" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("[DELETE /api/admin/ornaments/[id]]", err);
    return NextResponse.json({ error: "刪除吊飾失敗" }, { status: 500 });
  }
}
