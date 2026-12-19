export type JobStatus = "pending" | "running" | "finished";

export type PendingJob = {
  id: string;
  name: string;
  section: string;
  sortOrder?: number;
  updatedAt?: string | null;
  updatedBy?: string | null;
};

export type RunningJob = {
  id: string;
  name: string;
  location: string;
  progress: number;
  sortOrder?: number;
  updatedAt?: string | null;
  updatedBy?: string | null;
};

export type FinishedJob = {
  id: string;
  name: string;
  qty: number | null;
  delivered: boolean;
  sortOrder?: number;
  updatedAt?: string | null;
  updatedBy?: string | null;
};

export type BoardSnapshot = {
  version: number;
  pending: PendingJob[];
  running: RunningJob[];
  finished: FinishedJob[];
  boardDate: string;
  updatedAt?: string | null;
};

export type SyncState = "loading" | "syncing" | "live" | "saved" | "local" | "offline" | "error";

export type SyncMode = "cloud" | "file" | "browser";

export type ToastState = {
  message: string;
  tone?: "info" | "error";
  undo?: () => void;
};

export type JobRow = {
  id: string;
  name: string;
  status: JobStatus;
  section: string | null;
  location: string | null;
  progress: number;
  qty: number | null;
  delivered: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  deleted_at: string | null;
};

export type BoardMetaRow = {
  id: string;
  board_date: string;
  updated_at: string;
  updated_by: string | null;
};

export const PENDING_SECTIONS = [
  "PRINTING SECTION",
  "CUTTING SECTION",
  "DIE CUTTING SECTION",
  "FOILING & EMBOSSING",
  "MANUAL MAKING SECTION",
] as const;

export const LOCATIONS = [
  "BIG MACHINE",
  "GTO",
  "DIE CUTTING",
  "FOILING & EMBOSSING",
  "MANUAL",
  "DIGITAL PRINTING",
  "PRINTING",
  "CUTTING",
  "FINAL MAKING",
];

export const SECTION_TO_LOCATION: Record<string, string> = {
  "PRINTING SECTION": "BIG MACHINE",
  "CUTTING SECTION": "CUTTING",
  "DIE CUTTING SECTION": "DIE CUTTING",
  "FOILING & EMBOSSING": "FOILING & EMBOSSING",
  "MANUAL MAKING SECTION": "MANUAL",
};

const LEGACY_SECTION_MAP: Record<string, string> = {
  "FINAL MAKING SECTION": "MANUAL MAKING SECTION",
};

/** Maps legacy renamed section names so existing saved/cloud jobs never disappear. */
export function normalizeSection(section: string | null | undefined): string {
  const raw = (section || "").trim();
  if (!raw) return PENDING_SECTIONS[0];
  return LEGACY_SECTION_MAP[raw] ?? raw;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** Generates a standards-compliant UUID v4 (compatible with Postgres uuid columns). */
export function uid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function todayCode(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(2);
  return `${dd}-${mm}-${yy}`;
}

export function emptyBoard(): BoardSnapshot {
  return {
    version: 1,
    pending: [],
    running: [],
    finished: [],
    boardDate: todayCode(),
    updatedAt: null,
  };
}

export function isValidSnapshot(raw: unknown): raw is BoardSnapshot {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  return Array.isArray(obj.pending) && Array.isArray(obj.running) && Array.isArray(obj.finished);
}

export function normalizeSnapshot(raw: BoardSnapshot): BoardSnapshot {
  return {
    version: 1,
    pending: raw.pending
      .filter((j) => j && typeof j.id === "string" && typeof j.name === "string" && typeof j.section === "string")
      .map((j, idx) => ({
        id: j.id,
        name: j.name.trim().toUpperCase(),
        section: normalizeSection(j.section),
        sortOrder: typeof j.sortOrder === "number" ? j.sortOrder : idx,
        updatedAt: typeof j.updatedAt === "string" ? j.updatedAt : null,
        updatedBy: typeof j.updatedBy === "string" ? j.updatedBy : null,
      })),
    running: raw.running
      .filter((j) => j && typeof j.id === "string" && typeof j.name === "string" && typeof j.location === "string")
      .map((j, idx) => ({
        id: j.id,
        name: j.name.trim().toUpperCase(),
        location: j.location,
        progress: Number.isFinite(Number(j.progress)) ? Math.max(0, Math.min(100, Math.round(Number(j.progress)))) : 0,
        sortOrder: typeof j.sortOrder === "number" ? j.sortOrder : idx,
        updatedAt: typeof j.updatedAt === "string" ? j.updatedAt : null,
        updatedBy: typeof j.updatedBy === "string" ? j.updatedBy : null,
      })),
    finished: raw.finished
      .filter((j) => j && typeof j.id === "string" && typeof j.name === "string")
      .map((j, idx) => ({
        id: j.id,
        name: j.name.trim().toUpperCase(),
        qty:
          j.qty === null || j.qty === undefined || !Number.isFinite(Number(j.qty)) || Number(j.qty) < 0
            ? null
            : Math.round(Number(j.qty)),
        delivered: Boolean(j.delivered),
        sortOrder: typeof j.sortOrder === "number" ? j.sortOrder : idx,
        updatedAt: typeof j.updatedAt === "string" ? j.updatedAt : null,
        updatedBy: typeof j.updatedBy === "string" ? j.updatedBy : null,
      })),
    boardDate:
      typeof raw.boardDate === "string" && raw.boardDate.trim() ? raw.boardDate.trim().toUpperCase() : todayCode(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
  };
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return "Ready";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Saved";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function shortActor(email: string | null | undefined): string | null {
  if (!email || email === "unknown") return null;
  const idx = email.indexOf("@");
  return idx > 0 ? email.slice(0, idx) : email;
}
