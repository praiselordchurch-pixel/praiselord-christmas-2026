import crypto from "node:crypto";
import type { NextRequest } from "next/server";

export const ADMIN_COOKIE_NAME = "praiselord_xmas_admin";

export function getAdminPin(): string {
  return (process.env.ADMIN_PIN || "2026").trim();
}

export function createAdminToken(pin: string): string {
  const secret = process.env.DATABASE_URL || "praiselord-christmas-2026-local";
  return crypto
    .createHmac("sha256", secret)
    .update(`praiselord-admin:${pin}`)
    .digest("hex");
}

export function isAdminAuthenticated(req: NextRequest): boolean {
  const expectedPin = getAdminPin();
  const expectedToken = createAdminToken(expectedPin);

  const cookieVal = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (cookieVal && cookieVal === expectedToken) {
    return true;
  }

  const headerPin = req.headers.get("x-admin-pin")?.trim();
  if (headerPin && headerPin === expectedPin) {
    return true;
  }

  return false;
}

const BLOCKED_WORDS = [
  "幹你娘",
  "靠北",
  "靠腰",
  "操你",
  "媽的",
  "王八蛋",
  "智障",
  "白癡",
  "去死",
  "fuck",
  "shit",
  "bitch",
];

/**
 * 簡易不雅字過濾，守護教會聖誕祝福牆溫馨友善
 */
export function sanitizeCampusText(raw: string, maxLen: number): string {
  let clean = raw.replace(/\s+/g, " ").trim().slice(0, maxLen);
  for (const word of BLOCKED_WORDS) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    clean = clean.replace(new RegExp(escaped, "gi"), "✨");
  }
  return clean;
}
