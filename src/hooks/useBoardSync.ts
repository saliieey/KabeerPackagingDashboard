import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { isCloudConfigured, supabase } from "../lib/supabase";
import {
  emptyBoard,
  isUuid,
  isValidSnapshot,
  normalizeSection,
  normalizeSnapshot,
  SECTION_TO_LOCATION,
  todayCode,
  uid,
  type BoardMetaRow,
  type BoardSnapshot,
  type FinishedJob,
  type JobRow,
  type PendingJob,
  type RunningJob,
  type SyncMode,
  type SyncState,
  type ToastState,
} from "../types/board";

const STORAGE_KEY = "kabeer-board-v3";

function loadLocalSnapshot(): BoardSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyBoard();
    const parsed: unknown = JSON.parse(raw);
    if (!isValidSnapshot(parsed)) return emptyBoard();
    return normalizeSnapshot(parsed);
  } catch {
    return emptyBoard();
  }
}

function saveLocalSnapshot(snapshot: BoardSnapshot) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Non-fatal browser storage error
  }
}

function rowsToBuckets(rows: JobRow[]): {
  pending: PendingJob[];
  running: RunningJob[];
  finished: FinishedJob[];
} {
  const active = rows
    .filter((r) => !r.deleted_at)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.created_at.localeCompare(b.created_at));

  const pending: PendingJob[] = [];
  const running: RunningJob[] = [];
  const finished: FinishedJob[] = [];

  for (const r of active) {
    if (r.status === "pending") {
      pending.push({
        id: r.id,
        name: r.name,
        section: normalizeSection(r.section),
        sortOrder: r.sort_order,
        updatedAt: r.updated_at,
        updatedBy: r.updated_by,
      });
    } else if (r.status === "running") {
      running.push({
        id: r.id,
        name: r.name,
        location: r.location || "MANUAL",
        progress: Math.max(0, Math.min(100, Math.round(Number(r.progress) || 0))),
        sortOrder: r.sort_order,
        updatedAt: r.updated_at,
        updatedBy: r.updated_by,
      });
    } else {
      finished.push({
        id: r.id,
        name: r.name,
        qty: r.qty === null || r.qty === undefined ? null : Math.max(0, Math.round(Number(r.qty))),
        delivered: Boolean(r.delivered),
        sortOrder: r.sort_order,
        updatedAt: r.updated_at,
        updatedBy: r.updated_by,
      });
    }
  }

  return { pending, running, finished };
}

function applyRowToBuckets(
  prev: { pending: PendingJob[]; running: RunningJob[]; finished: FinishedJob[] },
  row: JobRow
) {
  const pending = prev.pending.filter((j) => j.id !== row.id);
  const running = prev.running.filter((j) => j.id !== row.id);
  const finished = prev.finished.filter((j) => j.id !== row.id);

  if (row.deleted_at) {
    return { pending, running, finished };
  }

  const byOrder = <T extends { sortOrder?: number }>(a: T, b: T) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0);

  if (row.status === "pending") {
    pending.push({
      id: row.id,
      name: row.name,
      section: normalizeSection(row.section),
      sortOrder: row.sort_order,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    });
    pending.sort(byOrder);
  } else if (row.status === "running") {
    running.push({
      id: row.id,
      name: row.name,
      location: row.location || "MANUAL",
      progress: Math.max(0, Math.min(100, Math.round(Number(row.progress) || 0))),
      sortOrder: row.sort_order,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    });
    running.sort(byOrder);
  } else {
    finished.push({
      id: row.id,
      name: row.name,
      qty: row.qty === null || row.qty === undefined ? null : Math.max(0, Math.round(Number(row.qty))),
      delivered: Boolean(row.delivered),
      sortOrder: row.sort_order,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    });
    finished.sort(byOrder);
  }

  return { pending, running, finished };
}

type UseBoardSyncParams = {
  onToast: (toast: ToastState) => void;
};

export function useBoardSync({ onToast }: UseBoardSyncParams) {
  const [pending, setPending] = useState<PendingJob[]>([]);
  const [running, setRunning] = useState<RunningJob[]>([]);
  const [finished, setFinished] = useState<FinishedJob[]>([]);
  const [boardDate, setBoardDate] = useState<string>(todayCode());
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<SyncState>("loading");
  const [syncMode, setSyncMode] = useState<SyncMode>(isCloudConfigured ? "cloud" : "file");

  // Cloud auth & role state (fail-closed: defaults to viewer until role is verified)
  const [authReady, setAuthReady] = useState(!isCloudConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<"admin" | "viewer">(isCloudConfigured ? "viewer" : "admin");
  const [roleReady, setRoleReady] = useState(!isCloudConfigured);
  const isAdmin = !isCloudConfigured || role === "admin";
  const lastUserIdRef = useRef<string | null>(null);

  const hydratedRef = useRef(false);
  const skipLocalSaveRef = useRef(true);
  const dirtyLocalFileRef = useRef(false);
  const latestLocalSnapshotRef = useRef<BoardSnapshot>(emptyBoard());
  const progressTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const qtyTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const dateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCloudWritesRef = useRef(0);
  const isRealtimeConnectedRef = useRef(false);

  const setBuckets = useCallback(
    (buckets: { pending: PendingJob[]; running: RunningJob[]; finished: FinishedJob[] }) => {
      setPending(buckets.pending);
      setRunning(buckets.running);
      setFinished(buckets.finished);
    },
    []
  );

  // Track auth session when Supabase cloud mode is configured
  useEffect(() => {
    if (!isCloudConfigured || !supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const initialSession = data.session ?? null;
      lastUserIdRef.current = initialSession?.user.id ?? null;
      setSession(initialSession);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const nextUserId = nextSession?.user.id ?? null;
      const userChanged = nextUserId !== lastUserIdRef.current;
      lastUserIdRef.current = nextUserId;
      setSession(nextSession ?? null);
      if (!nextSession) {
        hydratedRef.current = false;
        setPending([]);
        setRunning([]);
        setFinished([]);
        setBoardDate(todayCode());
        setLastSyncedAt(null);
        setRole("viewer");
        setRoleReady(false);
      } else if (userChanged) {
        setRole("viewer");
        setRoleReady(false);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<string | null> => {
    if (!supabase) return "Cloud database is not configured.";
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return error.message || "Invalid email or password.";
    return null;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    onToast({ message: "Signed out" });
  }, [onToast]);

  const markCloudWriteStart = () => {
    pendingCloudWritesRef.current += 1;
    setSyncState("syncing");
  };

  const markCloudWriteEnd = (ok: boolean, updatedAt?: string) => {
    pendingCloudWritesRef.current = Math.max(0, pendingCloudWritesRef.current - 1);
    if (updatedAt) setLastSyncedAt(updatedAt);
    if (!ok) {
      setSyncState(navigator.onLine ? "error" : "offline");
      return;
    }
    if (pendingCloudWritesRef.current === 0) {
      if (!navigator.onLine) {
        setSyncState("offline");
      } else {
        setSyncState(isRealtimeConnectedRef.current ? "live" : "saved");
      }
    }
  };

  // Cloud fetch helper (also used on wake/focus/reconnect/error recovery)
  const fetchCloudBoard = useCallback(async () => {
    if (!supabase || !session) return;
    if (!navigator.onLine) {
      setSyncState("offline");
      return;
    }
    try {
      const [jobsRes, metaRes, roleRes] = await Promise.all([
        supabase
          .from("jobs")
          .select("*")
          .is("deleted_at", null)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase.from("board_meta").select("*").eq("id", "default").maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", session.user.id).maybeSingle(),
      ]);

      if (jobsRes.error) throw jobsRes.error;
      if (metaRes.error) throw metaRes.error;

      // Fail-closed: if role query errors or returns no admin row, stay viewer
      if (!roleRes.error && roleRes.data?.role === "admin") {
        setRole("admin");
      } else {
        setRole("viewer");
      }
      setRoleReady(true);

      const rows = (jobsRes.data || []) as JobRow[];
      const buckets = rowsToBuckets(rows);
      setBuckets(buckets);

      const meta = metaRes.data as BoardMetaRow | null;
      if (meta?.board_date) {
        setBoardDate(meta.board_date);
      }
      const syncedIso = meta?.updated_at || new Date().toISOString();
      setLastSyncedAt(syncedIso);
      saveLocalSnapshot({
        version: 1,
        pending: buckets.pending,
        running: buckets.running,
        finished: buckets.finished,
        boardDate: meta?.board_date || todayCode(),
        updatedAt: syncedIso,
      });
      hydratedRef.current = true;
      setSyncState(isRealtimeConnectedRef.current ? "live" : "saved");
    } catch {
      setSyncState(navigator.onLine ? "error" : "offline");
      if (!hydratedRef.current) {
        onToast({ message: "Could not load live board — check connection", tone: "error" });
      }
    }
  }, [session, setBuckets, onToast]);

  const bucketsRef = useRef({ pending, running, finished });
  useEffect(() => {
    bucketsRef.current = { pending, running, finished };
  }, [pending, running, finished]);

  // Cloud subscription + wake/focus/online recovery
  useEffect(() => {
    if (!isCloudConfigured || !supabase || !session) return;

    setSyncMode("cloud");
    setSyncState("loading");
    void fetchCloudBoard();

    const channel = supabase
      .channel("kabeer-production-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "jobs" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const oldId = (payload.old as Partial<JobRow>)?.id;
          if (!oldId) return;
          const next = {
            pending: bucketsRef.current.pending.filter((j) => j.id !== oldId),
            running: bucketsRef.current.running.filter((j) => j.id !== oldId),
            finished: bucketsRef.current.finished.filter((j) => j.id !== oldId),
          };
          bucketsRef.current = next;
          setBuckets(next);
          setLastSyncedAt(new Date().toISOString());
          return;
        }

        const incoming = payload.new as JobRow;
        if (!incoming?.id) return;

        // Avoid jittering an input the user is actively dragging/typing
        if (progressTimersRef.current.has(incoming.id) || qtyTimersRef.current.has(incoming.id)) {
          return;
        }

        const next = applyRowToBuckets(bucketsRef.current, incoming);
        bucketsRef.current = next;
        setBuckets(next);
        setLastSyncedAt(incoming.updated_at || new Date().toISOString());
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "board_meta" }, (payload) => {
        if (dateTimerRef.current) return;
        const meta = payload.new as BoardMetaRow;
        if (meta?.board_date) {
          setBoardDate(meta.board_date);
          setLastSyncedAt(meta.updated_at || new Date().toISOString());
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          isRealtimeConnectedRef.current = true;
          if (pendingCloudWritesRef.current === 0 && hydratedRef.current) {
            setSyncState("live");
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          isRealtimeConnectedRef.current = false;
          setSyncState(navigator.onLine ? "saved" : "offline");
        }
      });

    const handleWake = () => {
      if (document.visibilityState === "visible") {
        void fetchCloudBoard();
      }
    };
    const handleOnline = () => {
      setSyncState("syncing");
      void fetchCloudBoard();
    };
    const handleOffline = () => {
      isRealtimeConnectedRef.current = false;
      setSyncState("offline");
    };

    window.addEventListener("focus", handleWake);
    document.addEventListener("visibilitychange", handleWake);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      isRealtimeConnectedRef.current = false;
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      void supabase?.removeChannel(channel);
    };
  }, [session, fetchCloudBoard, setBuckets]);

  // Local mode hydration (when Supabase env vars are NOT set)
  useEffect(() => {
    if (isCloudConfigured) return;
    let cancelled = false;

    async function hydrateLocal() {
      if (window.location.protocol === "file:") {
        const local = loadLocalSnapshot();
        if (cancelled) return;
        setBuckets({ pending: local.pending, running: local.running, finished: local.finished });
        setBoardDate(local.boardDate);
        setLastSyncedAt(local.updatedAt ?? null);
        setSyncMode("browser");
        setSyncState("local");
        skipLocalSaveRef.current = true;
        hydratedRef.current = true;
        return;
      }

      try {
        const res = await fetch("/api/board", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as BoardSnapshot & { recoveredFromBackup?: boolean };
        if (cancelled) return;
        const clean = normalizeSnapshot(data);
        setBuckets({ pending: clean.pending, running: clean.running, finished: clean.finished });
        setBoardDate(clean.boardDate);
        setLastSyncedAt(clean.updatedAt ?? null);
        setSyncMode("file");
        setSyncState("saved");
        saveLocalSnapshot(clean);
        skipLocalSaveRef.current = true;
        hydratedRef.current = true;
        if (data.recoveredFromBackup) {
          onToast({ message: "Recovered saved work from automatic backup" });
        }
      } catch {
        if (cancelled) return;
        const local = loadLocalSnapshot();
        setBuckets({ pending: local.pending, running: local.running, finished: local.finished });
        setBoardDate(local.boardDate);
        setLastSyncedAt(local.updatedAt ?? null);
        setSyncMode("browser");
        setSyncState("local");
        skipLocalSaveRef.current = true;
        hydratedRef.current = true;
      }
    }

    void hydrateLocal();
    return () => {
      cancelled = true;
    };
  }, [onToast, setBuckets]);

  // Local mode auto-save (file via /api/board + localStorage mirror)
  useEffect(() => {
    if (isCloudConfigured || !hydratedRef.current) return;

    const snapshot: BoardSnapshot = {
      version: 1,
      pending,
      running,
      finished,
      boardDate,
      updatedAt: lastSyncedAt,
    };
    latestLocalSnapshotRef.current = snapshot;

    if (skipLocalSaveRef.current) {
      skipLocalSaveRef.current = false;
      return;
    }

    const nowIso = new Date().toISOString();
    saveLocalSnapshot({ ...snapshot, updatedAt: nowIso });

    if (syncMode !== "file") {
      setLastSyncedAt(nowIso);
      setSyncState("local");
      return;
    }

    dirtyLocalFileRef.current = true;
    setSyncState("syncing");

    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/board", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(snapshot),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const result = (await res.json()) as { updatedAt?: string };
        dirtyLocalFileRef.current = false;
        const savedAt = result.updatedAt || new Date().toISOString();
        setLastSyncedAt(savedAt);
        setSyncState("saved");
        saveLocalSnapshot({ ...snapshot, updatedAt: savedAt });
      } catch {
        setSyncState("error");
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [pending, running, finished, boardDate, syncMode]);

  // Flush pending local file save on tab/laptop close
  useEffect(() => {
    if (isCloudConfigured || syncMode !== "file") return;
    const flush = () => {
      if (!dirtyLocalFileRef.current) return;
      try {
        void fetch("/api/board", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(latestLocalSnapshotRef.current),
          keepalive: true,
        });
        dirtyLocalFileRef.current = false;
      } catch {
        // Local mirror is already written
      }
    };
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, [syncMode]);

  // Actions
  const addPending = useCallback(
    async (name: string, section: string) => {
      if (!isAdmin) return;
      const cleanName = name.trim().toUpperCase();
      if (!cleanName) return;
      const sortOrder = Date.now();
      const job: PendingJob = {
        id: uid(),
        name: cleanName,
        section,
        sortOrder,
        updatedBy: session?.user.email ?? null,
      };
      setPending((p) => [...p, job]);
      onToast({ message: `${cleanName} added to ${section}` });

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase.from("jobs").insert({
          id: job.id,
          name: job.name,
          status: "pending",
          section: job.section,
          location: null,
          progress: 0,
          qty: null,
          delivered: false,
          sort_order: sortOrder,
        });
        if (error) {
          setPending((p) => p.filter((j) => j.id !== job.id));
          markCloudWriteEnd(false);
          onToast({ message: `Failed to save ${cleanName} — try again`, tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [isAdmin, onToast, session]
  );

  const addRunning = useCallback(
    async (name: string, location: string, progress: number) => {
      if (!isAdmin) return;
      const cleanName = name.trim().toUpperCase();
      if (!cleanName) return;
      const sortOrder = Date.now();
      const job: RunningJob = {
        id: uid(),
        name: cleanName,
        location,
        progress: Math.max(0, Math.min(100, Math.round(progress))),
        sortOrder,
        updatedBy: session?.user.email ?? null,
      };
      setRunning((p) => [...p, job]);
      onToast({ message: `${cleanName} started on ${location}` });

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase.from("jobs").insert({
          id: job.id,
          name: job.name,
          status: "running",
          section: null,
          location: job.location,
          progress: job.progress,
          qty: null,
          delivered: false,
          sort_order: sortOrder,
        });
        if (error) {
          setRunning((p) => p.filter((j) => j.id !== job.id));
          markCloudWriteEnd(false);
          onToast({ message: `Failed to save ${cleanName} — try again`, tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [isAdmin, onToast, session]
  );

  const addFinished = useCallback(
    async (name: string, qty: number | null) => {
      if (!isAdmin) return;
      const cleanName = name.trim().toUpperCase();
      if (!cleanName) return;
      const sortOrder = Date.now();
      const job: FinishedJob = {
        id: uid(),
        name: cleanName,
        qty: qty !== null && Number.isFinite(qty) && qty >= 0 ? Math.round(qty) : null,
        delivered: false,
        sortOrder,
        updatedBy: session?.user.email ?? null,
      };
      setFinished((p) => [...p, job]);
      onToast({ message: `${cleanName} marked ready to delivery` });

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase.from("jobs").insert({
          id: job.id,
          name: job.name,
          status: "finished",
          section: null,
          location: null,
          progress: 100,
          qty: job.qty,
          delivered: false,
          sort_order: sortOrder,
        });
        if (error) {
          setFinished((p) => p.filter((j) => j.id !== job.id));
          markCloudWriteEnd(false);
          onToast({ message: `Failed to save ${cleanName} — try again`, tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [isAdmin, onToast, session]
  );

  const movePendingToRunning = useCallback(
    async (job: PendingJob) => {
      if (!isAdmin) return;
      const targetLocation = SECTION_TO_LOCATION[job.section] ?? "MANUAL";
      const sortOrder = Date.now();
      const moved: RunningJob = {
        id: job.id,
        name: job.name,
        location: targetLocation,
        progress: 0,
        sortOrder,
        updatedBy: session?.user.email ?? null,
      };
      setPending((p) => p.filter((j) => j.id !== job.id));
      setRunning((p) => [...p, moved]);
      onToast({ message: `${job.name} moved to Running` });

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase
          .from("jobs")
          .update({
            status: "running",
            location: targetLocation,
            progress: 0,
            sort_order: sortOrder,
          })
          .eq("id", job.id);
        if (error) {
          markCloudWriteEnd(false);
          void fetchCloudBoard();
          onToast({ message: `Could not start ${job.name} — synced latest board`, tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [fetchCloudBoard, isAdmin, onToast, session]
  );

  const moveRunningToFinished = useCallback(
    async (job: RunningJob) => {
      if (!isAdmin) return;
      const sortOrder = Date.now();
      const moved: FinishedJob = {
        id: job.id,
        name: job.name,
        qty: null,
        delivered: false,
        sortOrder,
        updatedBy: session?.user.email ?? null,
      };
      setRunning((p) => p.filter((j) => j.id !== job.id));
      setFinished((p) => [...p, moved]);
      onToast({ message: `${job.name} finished — ready to delivery` });

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase
          .from("jobs")
          .update({
            status: "finished",
            progress: 100,
            qty: null,
            delivered: false,
            sort_order: sortOrder,
          })
          .eq("id", job.id);
        if (error) {
          markCloudWriteEnd(false);
          void fetchCloudBoard();
          onToast({ message: `Could not finish ${job.name} — synced latest board`, tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [fetchCloudBoard, isAdmin, onToast, session]
  );

  const updateRunningLocation = useCallback(
    async (id: string, location: string) => {
      if (!isAdmin) return;
      setRunning((p) => p.map((j) => (j.id === id ? { ...j, location } : j)));
      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase.from("jobs").update({ location }).eq("id", id);
        if (error) {
          markCloudWriteEnd(false);
          void fetchCloudBoard();
          onToast({ message: "Could not update location", tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [fetchCloudBoard, isAdmin, onToast, session]
  );

  const updateRunningProgress = useCallback(
    (id: string, progress: number) => {
      if (!isAdmin) return;
      const clamped = Math.max(0, Math.min(100, Math.round(progress)));
      setRunning((p) => p.map((j) => (j.id === id ? { ...j, progress: clamped } : j)));

      if (!isCloudConfigured || !supabase || !session) return;

      const existing = progressTimersRef.current.get(id);
      if (existing) clearTimeout(existing);
      setSyncState("syncing");

      const timer = setTimeout(async () => {
        progressTimersRef.current.delete(id);
        markCloudWriteStart();
        const { error } = await supabase!.from("jobs").update({ progress: clamped }).eq("id", id);
        if (error) {
          markCloudWriteEnd(false);
          onToast({ message: "Could not save progress — check connection", tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }, 280);

      progressTimersRef.current.set(id, timer);
    },
    [isAdmin, onToast, session]
  );

  const updateFinishedQty = useCallback(
    (id: string, qty: number | null) => {
      if (!isAdmin) return;
      const clean = qty === null || !Number.isFinite(qty) || qty < 0 ? null : Math.round(qty);
      setFinished((p) => p.map((j) => (j.id === id ? { ...j, qty: clean } : j)));

      if (!isCloudConfigured || !supabase || !session) return;

      const existing = qtyTimersRef.current.get(id);
      if (existing) clearTimeout(existing);
      setSyncState("syncing");

      const timer = setTimeout(async () => {
        qtyTimersRef.current.delete(id);
        markCloudWriteStart();
        const { error } = await supabase!.from("jobs").update({ qty: clean }).eq("id", id);
        if (error) {
          markCloudWriteEnd(false);
          onToast({ message: "Could not save quantity — check connection", tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }, 320);

      qtyTimersRef.current.set(id, timer);
    },
    [isAdmin, onToast, session]
  );

  const toggleFinishedDelivered = useCallback(
    async (job: FinishedJob) => {
      if (!isAdmin) return;
      const nextDelivered = !job.delivered;
      setFinished((p) => p.map((j) => (j.id === job.id ? { ...j, delivered: nextDelivered } : j)));

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase
          .from("jobs")
          .update({ delivered: nextDelivered })
          .eq("id", job.id);
        if (error) {
          setFinished((p) => p.map((j) => (j.id === job.id ? { ...j, delivered: job.delivered } : j)));
          markCloudWriteEnd(false);
          onToast({ message: "Could not update delivery status", tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [isAdmin, onToast, session]
  );

  const deletePending = useCallback(
    async (job: PendingJob, index: number) => {
      if (!isAdmin) return;
      setPending((p) => p.filter((j) => j.id !== job.id));

      const undo = async () => {
        setPending((p) => {
          if (p.some((item) => item.id === job.id)) return p;
          const copy = [...p];
          copy.splice(Math.min(index, copy.length), 0, job);
          return copy;
        });
        if (isCloudConfigured && supabase && session) {
          markCloudWriteStart();
          const { error } = await supabase.from("jobs").update({ deleted_at: null }).eq("id", job.id);
          markCloudWriteEnd(!error, new Date().toISOString());
          if (error) void fetchCloudBoard();
        }
      };

      onToast({ message: `${job.name} removed`, undo: () => void undo() });

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase
          .from("jobs")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", job.id);
        if (error) {
          markCloudWriteEnd(false);
          void fetchCloudBoard();
          onToast({ message: `Could not delete ${job.name}`, tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [fetchCloudBoard, isAdmin, onToast, session]
  );

  const deleteRunning = useCallback(
    async (job: RunningJob, index: number) => {
      if (!isAdmin) return;
      setRunning((p) => p.filter((j) => j.id !== job.id));

      const undo = async () => {
        setRunning((p) => {
          if (p.some((item) => item.id === job.id)) return p;
          const copy = [...p];
          copy.splice(Math.min(index, copy.length), 0, job);
          return copy;
        });
        if (isCloudConfigured && supabase && session) {
          markCloudWriteStart();
          const { error } = await supabase.from("jobs").update({ deleted_at: null }).eq("id", job.id);
          markCloudWriteEnd(!error, new Date().toISOString());
          if (error) void fetchCloudBoard();
        }
      };

      onToast({ message: `${job.name} removed`, undo: () => void undo() });

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase
          .from("jobs")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", job.id);
        if (error) {
          markCloudWriteEnd(false);
          void fetchCloudBoard();
          onToast({ message: `Could not delete ${job.name}`, tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [fetchCloudBoard, isAdmin, onToast, session]
  );

  const deleteFinished = useCallback(
    async (job: FinishedJob, index: number) => {
      if (!isAdmin) return;
      setFinished((p) => p.filter((j) => j.id !== job.id));

      const undo = async () => {
        setFinished((p) => {
          if (p.some((item) => item.id === job.id)) return p;
          const copy = [...p];
          copy.splice(Math.min(index, copy.length), 0, job);
          return copy;
        });
        if (isCloudConfigured && supabase && session) {
          markCloudWriteStart();
          const { error } = await supabase.from("jobs").update({ deleted_at: null }).eq("id", job.id);
          markCloudWriteEnd(!error, new Date().toISOString());
          if (error) void fetchCloudBoard();
        }
      };

      onToast({ message: `${job.name} removed`, undo: () => void undo() });

      if (isCloudConfigured && supabase && session) {
        markCloudWriteStart();
        const { error } = await supabase
          .from("jobs")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", job.id);
        if (error) {
          markCloudWriteEnd(false);
          void fetchCloudBoard();
          onToast({ message: `Could not delete ${job.name}`, tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }
    },
    [fetchCloudBoard, isAdmin, onToast, session]
  );

  const updateBoardDate = useCallback(
    (value: string) => {
      if (!isAdmin) return;
      const upper = value.toUpperCase();
      setBoardDate(upper);

      if (!isCloudConfigured || !supabase || !session) return;

      if (dateTimerRef.current) clearTimeout(dateTimerRef.current);
      setSyncState("syncing");
      dateTimerRef.current = setTimeout(async () => {
        dateTimerRef.current = null;
        markCloudWriteStart();
        const { error } = await supabase!
          .from("board_meta")
          .upsert({ id: "default", board_date: upper.trim() || todayCode() });
        if (error) {
          markCloudWriteEnd(false);
          onToast({ message: "Could not save board date", tone: "error" });
        } else {
          markCloudWriteEnd(true, new Date().toISOString());
        }
      }, 420);
    },
    [isAdmin, onToast, session]
  );

  const clearBoard = useCallback(async () => {
    if (!isAdmin) return;
    const nextDate = todayCode();
    setPending([]);
    setRunning([]);
    setFinished([]);
    setBoardDate(nextDate);
    onToast({ message: "Board cleared — ready for new jobs" });

    if (isCloudConfigured && supabase && session) {
      markCloudWriteStart();
      const [jobsRes, metaRes] = await Promise.all([
        supabase.from("jobs").update({ deleted_at: new Date().toISOString() }).is("deleted_at", null),
        supabase.from("board_meta").upsert({ id: "default", board_date: nextDate }),
      ]);
      if (jobsRes.error || metaRes.error) {
        markCloudWriteEnd(false);
        void fetchCloudBoard();
        onToast({ message: "Could not clear cloud board — synced latest state", tone: "error" });
      } else {
        markCloudWriteEnd(true, new Date().toISOString());
      }
    }
  }, [fetchCloudBoard, isAdmin, onToast, session]);

  const restoreFromBackup = useCallback(
    async (snapshot: BoardSnapshot) => {
      if (!isAdmin) return;
      const clean = normalizeSnapshot(snapshot);
      if (!isCloudConfigured || !supabase || !session) {
        setBuckets({ pending: clean.pending, running: clean.running, finished: clean.finished });
        setBoardDate(clean.boardDate);
        onToast({ message: "Backup restored successfully" });
        return;
      }

      markCloudWriteStart();
      const baseTime = Date.now();
      const rows = [
        ...clean.pending.map((j, idx) => ({
          id: isUuid(j.id) ? j.id : uid(),
          name: j.name,
          status: "pending" as const,
          section: j.section,
          location: null,
          progress: 0,
          qty: null,
          delivered: false,
          sort_order: baseTime + idx,
          deleted_at: null,
        })),
        ...clean.running.map((j, idx) => ({
          id: isUuid(j.id) ? j.id : uid(),
          name: j.name,
          status: "running" as const,
          section: null,
          location: j.location,
          progress: j.progress,
          qty: null,
          delivered: false,
          sort_order: baseTime + 1000 + idx,
          deleted_at: null,
        })),
        ...clean.finished.map((j, idx) => ({
          id: isUuid(j.id) ? j.id : uid(),
          name: j.name,
          status: "finished" as const,
          section: null,
          location: null,
          progress: 100,
          qty: j.qty,
          delivered: j.delivered,
          sort_order: baseTime + 2000 + idx,
          deleted_at: null,
        })),
      ];

      // Soft-delete current active rows first, then upsert backup rows
      const delRes = await supabase
        .from("jobs")
        .update({ deleted_at: new Date().toISOString() })
        .is("deleted_at", null);
      if (delRes.error) {
        markCloudWriteEnd(false);
        onToast({ message: "Backup restore failed", tone: "error" });
        return;
      }

      if (rows.length > 0) {
        const upRes = await supabase.from("jobs").upsert(rows, { onConflict: "id" });
        if (upRes.error) {
          markCloudWriteEnd(false);
          void fetchCloudBoard();
          onToast({ message: "Backup restore failed — check connection", tone: "error" });
          return;
        }
      }

      await supabase.from("board_meta").upsert({ id: "default", board_date: clean.boardDate });
      await fetchCloudBoard();
      markCloudWriteEnd(true, new Date().toISOString());
      onToast({ message: "Backup restored to live cloud board" });
    },
    [fetchCloudBoard, isAdmin, onToast, session, setBuckets]
  );

  return {
    pending,
    running,
    finished,
    boardDate,
    lastSyncedAt,
    syncState,
    syncMode,
    isCloudConfigured,
    authReady,
    session,
    role,
    roleReady,
    isAdmin,
    userEmail: session?.user.email ?? null,
    signIn,
    signOut,
    addPending,
    addRunning,
    addFinished,
    movePendingToRunning,
    moveRunningToFinished,
    updateRunningLocation,
    updateRunningProgress,
    updateFinishedQty,
    toggleFinishedDelivered,
    deletePending,
    deleteRunning,
    deleteFinished,
    updateBoardDate,
    clearBoard,
    restoreFromBackup,
    refresh: fetchCloudBoard,
  };
}
