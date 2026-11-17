import { db, nowIso, type ProfileRow } from "./db";

const SESSION_KEY = "ll_session_user";

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function base64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function deriveKey(password: string, saltB64: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: base64ToBuffer(saltB64),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return bufferToBase64(bits);
}

function makeSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bufferToBase64(bytes.buffer);
}

export function getSessionUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export function setSessionUser(user: SessionUser) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

export function clearSessionUser() {
  localStorage.removeItem(SESSION_KEY);
}

export function requireUser(): SessionUser {
  const user = getSessionUser();
  if (!user) throw new AuthError("未登录");
  return user;
}

function defaultProfile(userId: string): ProfileRow {
  return {
    userId,
    vocabularyLevel: "A1",
    listeningLevel: "A1",
    readingLevel: "A1",
    speakingLevel: "A1",
    writingLevel: "A1",
    grammarLevel: "A1",
    overallLevel: "A1",
    interests: ["生活", "科技"],
    dailyMinutes: 30,
    streakDays: 0,
    lastStudyDate: null,
    placementCompleted: false,
    masteredWordsEstimate: 0,
    weakGrammar: [],
    reportSummary: null,
    updatedAt: nowIso(),
  };
}

export async function registerUser(
  email: string,
  password: string,
  displayName: string
): Promise<SessionUser> {
  const normalized = email.toLowerCase().trim();
  if (!normalized || !password || password.length < 6 || !displayName.trim()) {
    throw new AuthError("请填写有效的邮箱、昵称和至少6位密码", 400);
  }
  const existing = await db.users.where("email").equals(normalized).first();
  if (existing) throw new AuthError("该邮箱已注册", 409);

  const id = crypto.randomUUID();
  const salt = makeSalt();
  const passwordHash = await deriveKey(password, salt);
  await db.transaction("rw", db.users, db.profiles, async () => {
    await db.users.add({
      id,
      email: normalized,
      passwordHash,
      salt,
      displayName: displayName.trim(),
      createdAt: nowIso(),
    });
    await db.profiles.add(defaultProfile(id));
  });

  const user = { id, email: normalized, displayName: displayName.trim() };
  setSessionUser(user);
  return user;
}

export async function loginUser(
  email: string,
  password: string
): Promise<SessionUser> {
  const normalized = email.toLowerCase().trim();
  const row = await db.users.where("email").equals(normalized).first();
  if (!row) throw new AuthError("邮箱或密码错误");
  const hash = await deriveKey(password, row.salt);
  if (hash !== row.passwordHash) throw new AuthError("邮箱或密码错误");
  const user = {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
  };
  setSessionUser(user);
  return user;
}

export function logoutUser() {
  clearSessionUser();
}

export async function listLocalAccounts(): Promise<
  { email: string; displayName: string }[]
> {
  const users = await db.users.toArray();
  return users.map((u) => ({ email: u.email, displayName: u.displayName }));
}
