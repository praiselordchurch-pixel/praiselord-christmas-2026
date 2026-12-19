import { neon } from "@neondatabase/serverless";
import {
  DEFAULT_EVENT_SETTINGS,
  type CardType,
  type EventSettings,
  type EventStatus,
  type OrnamentRecord,
  type OrnamentType,
  type SourceType,
} from "./types";

let schemaInitialized = false;
let schemaInitPromise: Promise<void> | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  return neon(url);
}

/**
 * 自動建立 Neon 資料表（防併發互鎖版）：
 * 1. 先做極輕量 SELECT 確認表與欄位皆已存在，100+ 人冷啟動湧入時完全不跑 CREATE/ALTER DDL 鎖
 * 2. 同一個 Serverless 實例內共用單一初始化 Promise，避免重複執行
 */
export async function ensureSchema(): Promise<void> {
  if (schemaInitialized || !isDatabaseConfigured()) return;
  if (schemaInitPromise) return schemaInitPromise;

  schemaInitPromise = (async () => {
    const sql = getSql();

    // 快速檢查：資料表與欄位皆已存在就直接通過，零 DDL 鎖競爭！
    try {
      await sql`SELECT enable_gift_voucher FROM event_settings LIMIT 1`;
      await sql`SELECT 1 FROM ornament_photos LIMIT 1`;
      schemaInitialized = true;
      return;
    } catch {
      // 資料表或新欄位尚未建立，執行首次初始化
    }

    await sql`
      CREATE TABLE IF NOT EXISTS event_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
        event_title TEXT NOT NULL DEFAULT '頌主聖誕2026',
        ended_message TEXT NOT NULL DEFAULT '感謝每一位來到頌主堂的大小朋友與弟兄姊妹！願以馬內利的平安與祝福常伴你我 ✨',
        enable_gift_voucher BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      ALTER TABLE event_settings
      ADD COLUMN IF NOT EXISTS enable_gift_voucher BOOLEAN NOT NULL DEFAULT FALSE
    `;

    await sql`
      INSERT INTO event_settings (id, status, event_title, ended_message, enable_gift_voucher)
      VALUES (
        1,
        'active',
        '頌主聖誕2026',
        '感謝每一位來到頌主堂的大小朋友與弟兄姊妹！願以馬內利的平安與祝福常伴你我 ✨',
        FALSE
      )
      ON CONFLICT (id) DO NOTHING
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS ornaments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        serial_number INTEGER GENERATED ALWAYS AS IDENTITY,
        ornament_type TEXT NOT NULL DEFAULT 'star' CHECK (ornament_type IN ('star', 'gingerbread', 'reindeer', 'gift', 'snowman')),
        nickname TEXT NOT NULL DEFAULT '平安天使',
        wish_text TEXT NOT NULL,
        card_type TEXT NOT NULL DEFAULT 'blessing' CHECK (card_type IN ('photo', 'character', 'doodle', 'blessing')),
        has_photo BOOLEAN NOT NULL DEFAULT FALSE,
        source TEXT NOT NULL DEFAULT 'mobile' CHECK (source IN ('mobile', 'kiosk')),
        is_visible BOOLEAN NOT NULL DEFAULT TRUE,
        is_redeemed BOOLEAN NOT NULL DEFAULT FALSE,
        redeemed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_ornaments_visible_created
        ON ornaments (is_visible, created_at ASC)
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS ornament_photos (
        ornament_id UUID PRIMARY KEY REFERENCES ornaments(id) ON DELETE CASCADE,
        mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
        data_base64 TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    schemaInitialized = true;
  })().finally(() => {
    schemaInitPromise = null;
  });

  return schemaInitPromise;
}

interface RawOrnamentRow {
  id: string;
  serial_number: number;
  ornament_type: OrnamentType;
  nickname: string;
  wish_text: string;
  card_type: CardType;
  has_photo: boolean;
  source: SourceType;
  is_visible: boolean;
  is_redeemed: boolean;
  redeemed_at: string | null;
  created_at: string;
}

function mapOrnamentRow(row: RawOrnamentRow): OrnamentRecord {
  return {
    id: row.id,
    serial_number: Number(row.serial_number),
    ornament_type: row.ornament_type,
    nickname: row.nickname,
    wish_text: row.wish_text,
    card_type: row.card_type,
    photo_url: row.has_photo ? `/api/ornaments/${row.id}/photo` : null,
    source: row.source,
    is_visible: Boolean(row.is_visible),
    is_redeemed: Boolean(row.is_redeemed),
    redeemed_at: row.redeemed_at ? new Date(row.redeemed_at).toISOString() : null,
    created_at: new Date(row.created_at).toISOString(),
  };
}

export async function getEventSettings(): Promise<EventSettings> {
  if (!isDatabaseConfigured()) {
    return DEFAULT_EVENT_SETTINGS;
  }
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT id, status, event_title, ended_message, enable_gift_voucher, updated_at
    FROM event_settings
    WHERE id = 1
    LIMIT 1
  `;
  if (!rows.length) return DEFAULT_EVENT_SETTINGS;
  const r = rows[0];
  return {
    id: Number(r.id),
    status: (r.status === "ended" ? "ended" : "active") as EventStatus,
    event_title: String(r.event_title),
    ended_message: String(r.ended_message),
    enable_gift_voucher: Boolean(r.enable_gift_voucher),
    updated_at: new Date(String(r.updated_at)).toISOString(),
  };
}

export async function getVisibleOrnamentCount(): Promise<number> {
  if (!isDatabaseConfigured()) return 0;
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS total
    FROM ornaments
    WHERE is_visible = TRUE
  `;
  return Number(rows[0]?.total ?? 0);
}

export async function getVisibleOrnaments(): Promise<OrnamentRecord[]> {
  if (!isDatabaseConfigured()) return [];
  await ensureSchema();
  const sql = getSql();
  const rows = (await sql`
    SELECT id, serial_number, ornament_type, nickname, wish_text, card_type,
           has_photo, source, is_visible, is_redeemed, redeemed_at, created_at
    FROM ornaments
    WHERE is_visible = TRUE
    ORDER BY created_at ASC
    LIMIT 1000
  `) as unknown as RawOrnamentRow[];
  return rows.map(mapOrnamentRow);
}

export async function getAllOrnamentsAdmin(): Promise<OrnamentRecord[]> {
  if (!isDatabaseConfigured()) return [];
  await ensureSchema();
  const sql = getSql();
  const rows = (await sql`
    SELECT id, serial_number, ornament_type, nickname, wish_text, card_type,
           has_photo, source, is_visible, is_redeemed, redeemed_at, created_at
    FROM ornaments
    ORDER BY created_at DESC
    LIMIT 1000
  `) as unknown as RawOrnamentRow[];
  return rows.map(mapOrnamentRow);
}

export async function createOrnamentWithPhoto(input: {
  ornamentType: OrnamentType;
  nickname: string;
  wishText: string;
  cardType: CardType;
  source: SourceType;
  isRedeemed?: boolean;
  photoMimeType?: string | null;
  photoBase64?: string | null;
}): Promise<OrnamentRecord> {
  await ensureSchema();
  const sql = getSql();
  const hasPhoto = Boolean(input.photoBase64);
  const redeemedAt = input.isRedeemed ? new Date().toISOString() : null;

  const inserted = (await sql`
    INSERT INTO ornaments (
      ornament_type, nickname, wish_text, card_type, has_photo, source, is_redeemed, redeemed_at
    )
    VALUES (
      ${input.ornamentType},
      ${input.nickname},
      ${input.wishText},
      ${input.cardType},
      ${hasPhoto},
      ${input.source},
      ${Boolean(input.isRedeemed)},
      ${redeemedAt}
    )
    RETURNING id, serial_number, ornament_type, nickname, wish_text, card_type,
              has_photo, source, is_visible, is_redeemed, redeemed_at, created_at
  `) as unknown as RawOrnamentRow[];

  const record = inserted[0];

  if (hasPhoto && input.photoBase64) {
    await sql`
      INSERT INTO ornament_photos (ornament_id, mime_type, data_base64)
      VALUES (${record.id}, ${input.photoMimeType || "image/jpeg"}, ${input.photoBase64})
    `;
  }

  return mapOrnamentRow(record);
}

export async function getOrnamentPhoto(
  ornamentId: string
): Promise<{ mimeType: string; dataBase64: string } | null> {
  if (!isDatabaseConfigured()) return null;
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT p.mime_type, p.data_base64
    FROM ornament_photos p
    INNER JOIN ornaments o ON o.id = p.ornament_id
    WHERE p.ornament_id = ${ornamentId}
    LIMIT 1
  `;
  if (!rows.length) return null;
  return {
    mimeType: String(rows[0].mime_type || "image/jpeg"),
    dataBase64: String(rows[0].data_base64),
  };
}

export async function redeemOrnament(id: string): Promise<boolean> {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    UPDATE ornaments
    SET is_redeemed = TRUE, redeemed_at = COALESCE(redeemed_at, NOW())
    WHERE id = ${id}
    RETURNING id
  `;
  return rows.length > 0;
}

export async function updateEventSettings(patch: {
  status?: EventStatus;
  event_title?: string;
  ended_message?: string;
  enable_gift_voucher?: boolean;
}): Promise<EventSettings> {
  await ensureSchema();
  const current = await getEventSettings();
  const nextStatus = patch.status ?? current.status;
  const nextTitle = (patch.event_title ?? current.event_title).trim() || DEFAULT_EVENT_SETTINGS.event_title;
  const nextEndedMsg = (patch.ended_message ?? current.ended_message).trim() || DEFAULT_EVENT_SETTINGS.ended_message;
  const nextGiftVoucher =
    typeof patch.enable_gift_voucher === "boolean"
      ? patch.enable_gift_voucher
      : current.enable_gift_voucher;

  const sql = getSql();
  const rows = await sql`
    UPDATE event_settings
    SET status = ${nextStatus},
        event_title = ${nextTitle},
        ended_message = ${nextEndedMsg},
        enable_gift_voucher = ${nextGiftVoucher},
        updated_at = NOW()
    WHERE id = 1
    RETURNING id, status, event_title, ended_message, enable_gift_voucher, updated_at
  `;
  const r = rows[0];
  return {
    id: Number(r.id),
    status: (r.status === "ended" ? "ended" : "active") as EventStatus,
    event_title: String(r.event_title),
    ended_message: String(r.ended_message),
    enable_gift_voucher: Boolean(r.enable_gift_voucher),
    updated_at: new Date(String(r.updated_at)).toISOString(),
  };
}

export async function updateOrnamentAdmin(
  id: string,
  patch: { is_visible?: boolean; is_redeemed?: boolean }
): Promise<OrnamentRecord | null> {
  await ensureSchema();
  const sql = getSql();
  const existing = (await sql`
    SELECT is_visible, is_redeemed, redeemed_at FROM ornaments WHERE id = ${id} LIMIT 1
  `) as unknown as { is_visible: boolean; is_redeemed: boolean; redeemed_at: string | null }[];
  if (!existing.length) return null;

  const nextVisible = patch.is_visible ?? existing[0].is_visible;
  const nextRedeemed = patch.is_redeemed ?? existing[0].is_redeemed;
  const nextRedeemedAt = nextRedeemed
    ? existing[0].redeemed_at ?? new Date().toISOString()
    : null;

  const rows = (await sql`
    UPDATE ornaments
    SET is_visible = ${nextVisible},
        is_redeemed = ${nextRedeemed},
        redeemed_at = ${nextRedeemedAt}
    WHERE id = ${id}
    RETURNING id, serial_number, ornament_type, nickname, wish_text, card_type,
              has_photo, source, is_visible, is_redeemed, redeemed_at, created_at
  `) as unknown as RawOrnamentRow[];
  return rows.length ? mapOrnamentRow(rows[0]) : null;
}

export async function deleteOrnamentAdmin(id: string): Promise<boolean> {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    DELETE FROM ornaments WHERE id = ${id} RETURNING id
  `;
  return rows.length > 0;
}

export async function resetAllOrnaments(): Promise<void> {
  await ensureSchema();
  const sql = getSql();
  await sql`TRUNCATE TABLE ornament_photos, ornaments RESTART IDENTITY`;
}
