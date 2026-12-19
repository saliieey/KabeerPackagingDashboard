import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  Printer,
  RotateCcw,
  Plus,
  Search,
  Trash2,
  Play,
  PackageCheck,
  Factory,
  Clock3,
  X,
  Truck,
  Check,
  MapPin,
  CalendarDays,
  Layers,
  Gauge,
  Boxes,
  CircleCheck,
  ArrowRight,
  ListFilter,
  Download,
  Upload,
  HardDrive,
  Loader2,
  Undo2,
  AlertTriangle,
  Wifi,
  WifiOff,
  LogOut,
  RefreshCw,
  Eye,
} from "lucide-react";
import { KLogo } from "./components/KLogo";
import { LoginScreen } from "./components/LoginScreen";
import { AddJobModal, ResetConfirmModal } from "./components/Modals";
import { PrintBoard } from "./components/PrintBoard";
import { useBoardSync } from "./hooks/useBoardSync";
import {
  formatShortTime,
  isValidSnapshot,
  LOCATIONS,
  PENDING_SECTIONS,
  shortActor,
  type BoardSnapshot,
  type JobStatus,
  type ToastState,
} from "./types/board";

function ProgressBar({ value }: { value: number }) {
  const color = value >= 75 ? "#00a651" : value >= 40 ? "#eab308" : "#e30613";
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full border border-black/10 bg-slate-200">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${value}%`, background: color }}
      />
    </div>
  );
}

export default function App() {
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("ALL");
  const [now, setNow] = useState(new Date());
  const [toast, setToast] = useState<ToastState | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [addType, setAddType] = useState<JobStatus>("pending");
  const [addName, setAddName] = useState("");
  const [addSection, setAddSection] = useState<string>(PENDING_SECTIONS[0]);
  const [addLocation, setAddLocation] = useState<string>(LOCATIONS[0]);
  const [addQty, setAddQty] = useState<string>("");
  const [addProgress, setAddProgress] = useState(10);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const showToast = useCallback((next: ToastState) => setToast(next), []);

  const board = useBoardSync({ onToast: showToast });

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 5000 : toast.tone === "error" ? 4200 : 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
  }, []);

  const q = search.trim().toUpperCase();
  const matches = (name: string) => !q || name.toUpperCase().includes(q);

  const filteredPending = useMemo(() => board.pending.filter((j) => matches(j.name)), [board.pending, q]);
  const filteredRunning = useMemo(
    () =>
      board.running.filter(
        (j) => matches(j.name) && (locationFilter === "ALL" || j.location === locationFilter)
      ),
    [board.running, q, locationFilter]
  );
  const filteredFinished = useMemo(() => board.finished.filter((j) => matches(j.name)), [board.finished, q]);

  const totalJobs = board.pending.length + board.running.length + board.finished.length;
  const totalPieces = board.finished.reduce((s, j) => s + (j.qty ?? 0), 0);
  const avgProgress = board.running.length
    ? Math.round(board.running.reduce((s, j) => s + j.progress, 0) / board.running.length)
    : 0;
  const activeMachines = new Set(board.running.map((r) => r.location)).size;
  const readyCount = board.finished.filter((f) => !f.delivered).length;

  const openAdd = (type: JobStatus, section?: string) => {
    if (!board.isAdmin) return;
    setAddType(type);
    if (section) setAddSection(section);
    setAddName("");
    setAddQty("");
    setAddProgress(10);
    setShowAdd(true);
  };

  const submitAdd = () => {
    if (!board.isAdmin) return;
    const name = addName.trim().toUpperCase();
    if (!name) return;
    if (addType === "pending") {
      void board.addPending(name, addSection);
    } else if (addType === "running") {
      void board.addRunning(name, addLocation, addProgress);
    } else {
      const qty = addQty ? parseInt(addQty, 10) : null;
      void board.addFinished(name, isNaN(qty as number) ? null : qty);
    }
    setShowAdd(false);
  };

  const exportBackup = () => {
    if (!board.isAdmin) return;
    const payload: BoardSnapshot = {
      version: 1,
      pending: board.pending,
      running: board.running,
      finished: board.finished,
      boardDate: board.boardDate,
      updatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kabeer-production-board-${board.boardDate.replace(/[^A-Z0-9-]/gi, "_")}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast({ message: "Backup downloaded (.json)" });
  };

  const handleRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    if (!board.isAdmin) return;
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!isValidSnapshot(parsed)) {
        showToast({ message: "Invalid backup file format", tone: "error" });
        return;
      }
      await board.restoreFromBackup(parsed);
      setSearch("");
      setLocationFilter("ALL");
    } catch {
      showToast({ message: "Could not read backup file", tone: "error" });
    }
  };

  // Cloud auth gates
  if (board.isCloudConfigured && !board.authReady) {
    return (
      <div className="bg-board flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-3 rounded-xl border-2 border-black bg-white px-5 py-4 shadow-[4px_4px_0_#0f172a]">
          <Loader2 className="h-5 w-5 animate-spin text-[#1e4fa3]" />
          <span className="text-sm font-extrabold">Starting Kabeer Production Board…</span>
        </div>
      </div>
    );
  }

  if (board.isCloudConfigured && !board.session) {
    return <LoginScreen onSignIn={board.signIn} />;
  }

  const clockStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  const renderSyncBadge = () => {
    if (board.syncState === "loading") {
      return (
        <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white/90">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading saved work…
        </span>
      );
    }
    if (board.syncState === "syncing") {
      return (
        <span className="flex items-center gap-1.5 rounded-full bg-yellow-300 px-3 py-1 text-[11px] font-extrabold text-black">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Syncing…
        </span>
      );
    }
    if (board.syncState === "offline") {
      return (
        <span className="flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-black">
          <WifiOff className="h-3.5 w-3.5" /> Offline — reconnecting
        </span>
      );
    }
    if (board.syncState === "error") {
      return (
        <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-[11px] font-extrabold text-white">
          <AlertTriangle className="h-3.5 w-3.5" /> Sync error — retry
        </span>
      );
    }
    if (board.syncMode === "cloud") {
      return (
        <span
          className="flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-[11px] font-bold text-emerald-200 ring-1 ring-emerald-300/40"
          title="Live multi-user sync enabled via Supabase Cloud"
        >
          <Wifi className="h-3.5 w-3.5 text-emerald-300" /> Live • {formatShortTime(board.lastSyncedAt)}
        </span>
      );
    }
    if (board.syncMode === "browser") {
      return (
        <span
          className="flex items-center gap-1.5 rounded-full bg-amber-300/95 px-3 py-1 text-[11px] font-extrabold text-black"
          title="Open using Start Kabeer Board.bat for PC auto-save, or configure Supabase for team cloud sync."
        >
          <HardDrive className="h-3.5 w-3.5" /> Browser Copy • {formatShortTime(board.lastSyncedAt)}
        </span>
      );
    }
    return (
      <span
        className="flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-[11px] font-bold text-emerald-200 ring-1 ring-emerald-300/40"
        title="Auto-saved to data/production-board.json on this PC"
      >
        <HardDrive className="h-3.5 w-3.5 text-emerald-300" /> Saved to PC • {formatShortTime(board.lastSyncedAt)}
      </span>
    );
  };

  return (
    <div className="bg-board min-h-screen pb-10">
      {board.isAdmin && (
        <input
          ref={restoreInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleRestoreFile}
        />
      )}

      {/* ============ SCREEN UI ============ */}
      <div className="no-print mx-auto max-w-[1440px] px-3 sm:px-5">
        <header className="mt-4 overflow-hidden rounded-xl border-[3px] border-black bg-[#1e4fa3] text-white shadow-[6px_6px_0_#0f172a]">
          <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <KLogo size={60} />
              <div>
                <h1 className="font-display text-[22px] font-black leading-none tracking-wide sm:text-[28px]">
                  KABEER PACKAGING SPC
                </h1>
                <p className="font-arabic mt-1 text-[15px] font-bold leading-tight text-white/95 sm:text-[17px]">
                  كبير للتعبئة والتغليف ش.ش.و
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/75">
                  Production Control Board • Factory Floor
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 ring-1 ring-white/25">
                <span className="animate-pulseDot h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="text-xs font-bold tracking-widest">LIVE</span>
                <span className="font-mono text-sm font-bold tabular-nums">{clockStr}</span>
              </div>

              <div className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-slate-900">
                <CalendarDays className="h-4 w-4 text-[#1e4fa3]" />
                {board.isAdmin ? (
                  <input
                    value={board.boardDate}
                    onChange={(e) => board.updateBoardDate(e.target.value)}
                    className="w-[86px] bg-transparent text-center font-display text-sm font-extrabold tracking-wider outline-none"
                    aria-label="Board date"
                  />
                ) : (
                  <span className="w-[86px] text-center font-display text-sm font-extrabold tracking-wider">
                    {board.boardDate}
                  </span>
                )}
              </div>

              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-extrabold text-[#1e4fa3] shadow transition hover:bg-slate-100 active:scale-[0.98]"
              >
                <Printer className="h-4 w-4" /> Print Board
              </button>
              {board.isAdmin && (
                <button
                  onClick={() => setShowResetConfirm(true)}
                  className="flex items-center gap-2 rounded-lg bg-black px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-[0.98]"
                  title="Clear all jobs (asks for confirmation)"
                >
                  <RotateCcw className="h-4 w-4" /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-2 border-t-2 border-white/25 bg-[#17408a] px-4 py-2 sm:flex-row sm:px-6">
            <p className="font-display text-sm font-extrabold tracking-[0.18em] sm:text-base">
              PRODUCTION UPDATES <span className="text-yellow-300">{board.boardDate}</span>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {board.syncMode === "cloud" && board.roleReady && !board.isAdmin && (
                <span
                  className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-yellow-200 ring-1 ring-white/25"
                  title="Only admin can edit jobs on this board"
                >
                  <Eye className="h-3.5 w-3.5" /> View Only
                </span>
              )}
              {renderSyncBadge()}
              {board.syncMode === "cloud" && (
                <>
                  <button
                    onClick={() => void board.refresh()}
                    className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/90 hover:bg-white/20"
                    title="Refresh latest board from cloud"
                  >
                    <RefreshCw className="h-3 w-3" /> Sync
                  </button>
                  <button
                    onClick={() => void board.signOut()}
                    className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/90 hover:bg-white/20"
                    title={board.userEmail ? `Signed in as ${board.userEmail}` : "Sign out"}
                  >
                    <LogOut className="h-3 w-3" /> {shortActor(board.userEmail) ?? "Sign out"}
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        {/* KPI Cards */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[4px_4px_0_#0f172a]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-500">Running Jobs</p>
                <p className="font-display mt-1 text-4xl font-black leading-none">{board.pending.length}</p>
                <p className="mt-2 text-xs font-semibold text-slate-500">Across {PENDING_SECTIONS.length} sections</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#e30613] text-white">
                <Clock3 className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-[#e30613]" style={{ width: `${Math.min(100, board.pending.length * 12)}%` }} />
            </div>
          </div>

          <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[4px_4px_0_#0f172a]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-500">Job Status</p>
                <p className="font-display mt-1 text-4xl font-black leading-none">{board.running.length}</p>
                <p className="mt-2 text-xs font-semibold text-slate-500">Avg progress {avgProgress}%</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-yellow-300 text-black ring-1 ring-black/20">
                <Factory className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-yellow-400" style={{ width: `${avgProgress}%` }} />
            </div>
          </div>

          <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[4px_4px_0_#0f172a]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-500">
                  Ready to Delivery
                </p>
                <p className="font-display mt-1 text-4xl font-black leading-none">{board.finished.length}</p>
                <p className="mt-2 text-xs font-semibold text-slate-500">
                  {totalPieces.toLocaleString()} PS total • {readyCount} waiting
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#00a651] text-white">
                <PackageCheck className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <Truck className="h-3.5 w-3.5" /> {board.finished.filter((f) => f.delivered).length} delivered
            </div>
          </div>

          <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[4px_4px_0_#0f172a]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-500">
                  Machines Active
                </p>
                <p className="font-display mt-1 text-4xl font-black leading-none">{activeMachines}</p>
                <p className="mt-2 text-xs font-semibold text-slate-500">Locations in use today</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#1e4fa3] text-white">
                <Gauge className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              {activeMachines === 0 ? (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-slate-400">
                  NONE ACTIVE
                </span>
              ) : (
                <>
                  {Array.from(new Set(board.running.map((r) => r.location)))
                    .slice(0, 3)
                    .map((l) => (
                      <span
                        key={l}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-slate-600"
                      >
                        {l}
                      </span>
                    ))}
                  {activeMachines > 3 && (
                    <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                      +{activeMachines - 3}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-5 flex flex-col gap-3 rounded-xl border-2 border-black bg-white p-3 shadow-[4px_4px_0_#0f172a] lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search job name..."
              className="w-full rounded-lg border-2 border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-semibold outline-none transition focus:border-[#1e4fa3] focus:bg-white"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-200 p-1 hover:bg-slate-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2">
              <ListFilter className="h-4 w-4 text-slate-500" />
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="rounded-lg border-2 border-slate-200 bg-white px-3 py-2.5 text-sm font-bold outline-none focus:border-[#1e4fa3]"
              >
                <option value="ALL">All Locations</option>
                {LOCATIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            {board.isAdmin && (
              <>
                <button
                  onClick={exportBackup}
                  className="flex items-center gap-1.5 rounded-lg border-2 border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
                  title="Download a JSON backup copy of the board"
                >
                  <Download className="h-4 w-4" /> Backup
                </button>
                <button
                  onClick={() => restoreInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-lg border-2 border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
                  title="Restore jobs from a previously downloaded JSON backup"
                >
                  <Upload className="h-4 w-4" /> Restore
                </button>

                <button
                  onClick={() => openAdd("pending")}
                  className="flex items-center justify-center gap-2 rounded-lg bg-black px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-slate-800 active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" /> Add Job
                </button>
              </>
            )}
          </div>
        </div>

        {/* Main Board */}
        <div className="mt-5 grid grid-cols-12 items-start gap-5">
          {/* PENDING */}
          <section className="col-span-12 xl:col-span-5">
            <div className="overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0_#0f172a]">
              <div className="border-b-[3px] border-black bg-white px-4 py-3 text-center">
                <p className="font-display text-lg font-black tracking-[0.2em] text-[#1e4fa3]">RUNNING JOB</p>
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  {filteredPending.length} jobs waiting • {board.pending.length} total
                </p>
              </div>

              <div className="divide-y-2 divide-black/90">
                {PENDING_SECTIONS.map((section) => {
                  const jobs = filteredPending.filter((j) => j.section === section);
                  const totalInSection = board.pending.filter((j) => j.section === section).length;
                  return (
                    <div key={section}>
                      <div className="flex items-center justify-between bg-[#e30613] px-3 py-2 text-white">
                        <span className="flex items-center gap-2">
                          <Layers className="h-4 w-4 opacity-90" />
                          <span className="font-display text-[13px] font-extrabold tracking-wider sm:text-sm">
                            {section}
                          </span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-[#e30613]">
                            {totalInSection}
                          </span>
                          {board.isAdmin && (
                            <button
                              onClick={() => openAdd("pending", section)}
                              className="flex h-6 w-6 items-center justify-center rounded-full bg-black/25 transition hover:bg-black/40"
                              title={`Add to ${section}`}
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          )}
                        </span>
                      </div>

                      {jobs.length === 0 ? (
                        <div className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-widest text-slate-400">
                          {q ? "No match" : "— No pending jobs —"}
                        </div>
                      ) : (
                        <ul>
                          {jobs.map((job, idx) => (
                            <li
                              key={job.id}
                              className="group flex items-center gap-3 border-b border-slate-200 px-3 py-2.5 transition last:border-0 hover:bg-red-50/60"
                              title={
                                job.updatedBy
                                  ? `Updated by ${shortActor(job.updatedBy)} at ${formatShortTime(job.updatedAt)}`
                                  : undefined
                              }
                            >
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 font-display text-xs font-black text-white">
                                {idx + 1}
                              </span>
                              <span className="flex-1 truncate text-sm font-bold tracking-wide">{job.name}</span>
                              {board.isAdmin && (
                                <>
                                  <span className="hidden items-center gap-1 opacity-0 transition group-hover:opacity-100 sm:flex">
                                    <button
                                      onClick={() => void board.movePendingToRunning(job)}
                                      className="flex items-center gap-1 rounded-md bg-yellow-300 px-2.5 py-1.5 text-[11px] font-extrabold text-black ring-1 ring-black/20 hover:bg-yellow-400"
                                      title="Start job — move to Running"
                                    >
                                      <Play className="h-3.5 w-3.5" /> START
                                    </button>
                                    <button
                                      onClick={() =>
                                        void board.deletePending(
                                          job,
                                          board.pending.findIndex((p) => p.id === job.id)
                                        )
                                      }
                                      className="rounded-md bg-white p-1.5 text-slate-500 ring-1 ring-slate-200 hover:bg-red-50 hover:text-red-600"
                                      title="Delete"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </span>
                                  <span className="flex items-center gap-1 sm:hidden">
                                    <button
                                      onClick={() => void board.movePendingToRunning(job)}
                                      className="flex h-8 w-8 items-center justify-center rounded-md bg-yellow-300 text-black ring-1 ring-black/20"
                                      title="Start job"
                                    >
                                      <Play className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() =>
                                        void board.deletePending(
                                          job,
                                          board.pending.findIndex((p) => p.id === job.id)
                                        )
                                      }
                                      className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-slate-500 ring-1 ring-slate-200"
                                      title="Delete"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </span>
                                </>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between bg-slate-50 px-4 py-3 text-xs font-bold text-slate-500">
                <span>
                  {board.isAdmin
                    ? "Tip: Press START to move a pending job to Running."
                    : "Live view — only admin can edit jobs."}
                </span>
                {board.isAdmin ? <ArrowRight className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN */}
          <div className="col-span-12 flex flex-col gap-5 xl:col-span-7">
            {/* RUNNING */}
            <section className="overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0_#0f172a]">
              <div className="grid grid-cols-12 items-center bg-yellow-300 px-3 py-2.5 text-black sm:px-4">
                <div className="col-span-7 sm:col-span-5">
                  <p className="font-display text-sm font-black tracking-widest sm:text-base">JOB STATUS</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">
                    {filteredRunning.length} on floor
                  </p>
                </div>
                <div className="col-span-5 text-right sm:col-span-3 sm:text-center">
                  <p className="font-display text-sm font-black tracking-widest sm:text-base">LOCATION</p>
                </div>
                <div className="mt-2 hidden text-center sm:col-span-4 sm:mt-0 sm:block">
                  <p className="font-display text-sm font-black tracking-widest">PROGRESS</p>
                </div>
              </div>

              {filteredRunning.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Factory className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-sm font-bold text-slate-500">
                    {q || locationFilter !== "ALL"
                      ? "No running jobs match your filter."
                      : board.isAdmin
                        ? "No running jobs yet. Start a pending job or click Add running job."
                        : "No running jobs yet."}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {filteredRunning.map((job, idx) => (
                    <li
                      key={job.id}
                      className="group px-3 py-3 transition hover:bg-yellow-50/50 sm:px-4"
                      title={
                        job.updatedBy
                          ? `Updated by ${shortActor(job.updatedBy)} at ${formatShortTime(job.updatedAt)}`
                          : undefined
                      }
                    >
                      <div className="grid grid-cols-12 items-center gap-2">
                        <div className="col-span-7 flex items-center gap-3 sm:col-span-5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 font-display text-xs font-black text-white">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-extrabold tracking-wide">{job.name}</p>
                            <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 sm:hidden">
                              <MapPin className="h-3 w-3" /> {job.location} • {job.progress}%
                            </p>
                          </div>
                        </div>

                        <div className="col-span-5 sm:col-span-3">
                          {board.isAdmin ? (
                            <select
                              value={job.location}
                              onChange={(e) => void board.updateRunningLocation(job.id, e.target.value)}
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-extrabold tracking-wide outline-none focus:border-[#1e4fa3]"
                            >
                              {LOCATIONS.map((l) => (
                                <option key={l} value={l}>
                                  {l}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="inline-flex w-full items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-extrabold tracking-wide text-slate-700">
                              {job.location}
                            </span>
                          )}
                        </div>

                        <div className="col-span-12 mt-2 sm:col-span-4 sm:mt-0">
                          <div className="flex items-center gap-2">
                            <div className="flex-1">
                              <ProgressBar value={job.progress} />
                            </div>
                            <span className="w-10 text-right font-display text-xs font-black tabular-nums">
                              {job.progress}%
                            </span>
                          </div>
                          {board.isAdmin && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={job.progress}
                                onChange={(e) => board.updateRunningProgress(job.id, parseInt(e.target.value, 10))}
                                className="flex-1"
                              />
                              <button
                                onClick={() => void board.moveRunningToFinished(job)}
                                className="flex shrink-0 items-center gap-1 rounded-md bg-[#00a651] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-600"
                                title="Mark finished"
                              >
                                <Check className="h-3.5 w-3.5" /> FINISH
                              </button>
                              <button
                                onClick={() =>
                                  void board.deleteRunning(
                                    job,
                                    board.running.findIndex((r) => r.id === job.id)
                                  )
                                }
                                className="rounded-md bg-white p-1.5 text-slate-400 ring-1 ring-slate-200 hover:text-red-600"
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-col gap-2 border-t-2 border-black/10 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-extrabold uppercase tracking-widest text-slate-500">Overall</span>
                  <div className="w-40">
                    <ProgressBar value={avgProgress} />
                  </div>
                  <span className="font-display text-sm font-black">{avgProgress}%</span>
                </div>
                {board.isAdmin && (
                  <button
                    onClick={() => openAdd("running")}
                    className="flex items-center gap-1.5 text-xs font-extrabold text-[#1e4fa3] hover:underline"
                  >
                    <Plus className="h-4 w-4" /> Add running job
                  </button>
                )}
              </div>
            </section>

            {/* FINISHED */}
            <section className="overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0_#0f172a]">
              <div className="flex items-center justify-between bg-[#00a651] px-3 py-2.5 text-white sm:px-4">
                <div>
                  <p className="font-display text-sm font-black tracking-widest sm:text-base">
                    FINISHED JOB — READY TO DELIVERY
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">
                    {board.finished.length} jobs • {totalPieces.toLocaleString()} PS
                  </p>
                </div>
                <span className="hidden items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-black text-[#00a651] sm:flex">
                  <Boxes className="h-3.5 w-3.5" /> {totalPieces.toLocaleString()} PS
                </span>
              </div>

              {filteredFinished.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm font-bold text-slate-500">
                  {q ? "No finished jobs match your search." : "No finished jobs yet."}
                </div>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {filteredFinished.map((job, idx) => (
                    <li
                      key={job.id}
                      className={`flex flex-wrap items-center gap-3 px-3 py-2.5 transition sm:px-4 ${
                        job.delivered ? "bg-emerald-50/70 opacity-70" : "hover:bg-emerald-50/40"
                      }`}
                      title={
                        job.updatedBy
                          ? `Updated by ${shortActor(job.updatedBy)} at ${formatShortTime(job.updatedAt)}`
                          : undefined
                      }
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 font-display text-xs font-black text-white">
                        {idx + 1}
                      </span>
                      <span
                        className={`min-w-0 flex-1 truncate text-sm font-extrabold tracking-wide ${
                          job.delivered ? "line-through decoration-emerald-600" : ""
                        }`}
                      >
                        {job.name}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {board.isAdmin ? (
                          <input
                            type="number"
                            min={0}
                            placeholder="Qty"
                            value={job.qty ?? ""}
                            onChange={(e) => {
                              const v = e.target.value === "" ? null : parseInt(e.target.value, 10);
                              board.updateFinishedQty(job.id, isNaN(v as number) ? null : v);
                            }}
                            className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-center text-sm font-extrabold tabular-nums outline-none focus:border-[#00a651]"
                          />
                        ) : (
                          <span className="min-w-[48px] text-right text-sm font-extrabold tabular-nums text-slate-800">
                            {job.qty !== null ? job.qty.toLocaleString() : "—"}
                          </span>
                        )}
                        <span className="text-xs font-black text-slate-500">PS</span>
                      </div>

                      {board.isAdmin ? (
                        <button
                          onClick={() => void board.toggleFinishedDelivered(job)}
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-extrabold ring-1 transition ${
                            job.delivered
                              ? "bg-slate-900 text-white ring-slate-900"
                              : "bg-white text-emerald-700 ring-emerald-200 hover:bg-emerald-50"
                          }`}
                        >
                          {job.delivered ? <CircleCheck className="h-3.5 w-3.5" /> : <Truck className="h-3.5 w-3.5" />}
                          {job.delivered ? "DELIVERED" : "READY"}
                        </button>
                      ) : (
                        <span
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-extrabold ring-1 ${
                            job.delivered
                              ? "bg-slate-900 text-white ring-slate-900"
                              : "bg-white text-emerald-700 ring-emerald-200"
                          }`}
                        >
                          {job.delivered ? <CircleCheck className="h-3.5 w-3.5" /> : <Truck className="h-3.5 w-3.5" />}
                          {job.delivered ? "DELIVERED" : "READY"}
                        </span>
                      )}

                      {board.isAdmin && (
                        <button
                          onClick={() =>
                            void board.deleteFinished(
                              job,
                              board.finished.findIndex((f) => f.id === job.id)
                            )
                          }
                          className="rounded-md bg-white p-1.5 text-slate-400 ring-1 ring-slate-200 hover:text-red-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-col gap-2 border-t-2 border-black/10 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-bold text-slate-500">
                  Total ready:{" "}
                  <span className="font-display text-base font-black text-slate-900">
                    {totalPieces.toLocaleString()} PS
                  </span>
                  <span className="ml-2 text-emerald-700">({readyCount} waiting pickup)</span>
                </p>
                {board.isAdmin && (
                  <button
                    onClick={() => openAdd("finished")}
                    className="flex items-center gap-1.5 text-xs font-extrabold text-[#00a651] hover:underline"
                  >
                    <Plus className="h-4 w-4" /> Add finished job
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>

        <p className="mt-6 text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          Kabeer Packaging SPC • Production Board •{" "}
          {board.syncMode === "cloud"
            ? board.isAdmin
              ? "Live cloud sync active across all staff devices"
              : "Live view-only board synced across all staff devices"
            : board.syncMode === "file"
              ? "Auto-saved to data/production-board.json on this PC"
              : "Browser local copy active — add Supabase keys for team cloud sync"}
        </p>
      </div>

      <PrintBoard
        boardDate={board.boardDate}
        pending={board.pending}
        running={board.running}
        finished={board.finished}
      />

      {board.isAdmin && (
        <>
          <AddJobModal
            open={showAdd}
            addType={addType}
            addName={addName}
            addSection={addSection}
            addLocation={addLocation}
            addQty={addQty}
            addProgress={addProgress}
            onClose={() => setShowAdd(false)}
            onChangeType={setAddType}
            onChangeName={setAddName}
            onChangeSection={setAddSection}
            onChangeLocation={setAddLocation}
            onChangeQty={setAddQty}
            onChangeProgress={setAddProgress}
            onSubmit={submitAdd}
          />

          <ResetConfirmModal
            open={showResetConfirm}
            totalJobs={totalJobs}
            isCloud={board.syncMode === "cloud"}
            onClose={() => setShowResetConfirm(false)}
            onBackup={exportBackup}
            onConfirm={() => {
              void board.clearBoard();
              setSearch("");
              setLocationFilter("ALL");
              setShowResetConfirm(false);
            }}
          />
        </>
      )}

      {toast && (
        <div className="no-print fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-50 w-max max-w-[calc(100vw-24px)] -translate-x-1/2">
          <div
            className={`animate-slideUp flex items-center gap-3 rounded-full border-2 border-black px-4 py-2.5 text-sm font-bold text-white shadow-[4px_4px_0_rgba(0,0,0,0.3)] ${
              toast.tone === "error" ? "bg-[#e30613]" : "bg-slate-900"
            }`}
          >
            {toast.tone === "error" ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-yellow-200" />
            ) : (
              <CircleCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span className="min-w-0 truncate">{toast.message}</span>
            {toast.undo && (
              <button
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
                className="flex items-center gap-1 rounded-full bg-yellow-300 px-2.5 py-0.5 text-xs font-black text-black hover:bg-yellow-400"
              >
                <Undo2 className="h-3 w-3" /> Undo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
