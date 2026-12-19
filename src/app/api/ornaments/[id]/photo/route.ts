import { NextResponse, type NextRequest } from "next/server";
import { getOrnamentPhoto } from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "無效的圖片編號" }, { status: 400 });
  }

  try {
    const photo = await getOrnamentPhoto(id);
    if (!photo) {
      return NextResponse.json({ error: "找不到圖片" }, { status: 404 });
    }

    const buffer = Buffer.from(photo.dataBase64, "base64");
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": photo.mimeType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "CDN-Cache-Control": "public, s-maxage=31536000, immutable",
      },
    });
  } catch (err) {
    console.error("[GET /api/ornaments/[id]/photo]", err);
    return NextResponse.json({ error: "讀取圖片失敗" }, { status: 500 });
  }
}
