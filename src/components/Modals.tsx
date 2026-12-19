import { AlertTriangle, Download, X } from "lucide-react";
import { LOCATIONS, PENDING_SECTIONS, todayCode, type JobStatus } from "../types/board";

type AddJobModalProps = {
  open: boolean;
  addType: JobStatus;
  addName: string;
  addSection: string;
  addLocation: string;
  addQty: string;
  addProgress: number;
  onClose: () => void;
  onChangeType: (t: JobStatus) => void;
  onChangeName: (v: string) => void;
  onChangeSection: (v: string) => void;
  onChangeLocation: (v: string) => void;
  onChangeQty: (v: string) => void;
  onChangeProgress: (v: number) => void;
  onSubmit: () => void;
};

export function AddJobModal(props: AddJobModalProps) {
  if (!props.open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center sm:pb-3"
      onClick={props.onClose}
    >
      <div
        className="animate-slideUp w-full max-w-md overflow-hidden rounded-2xl border-[3px] border-black bg-white shadow-[8px_8px_0_#0f172a]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-[#1e4fa3] px-5 py-4 text-white">
          <div>
            <h2 className="font-display text-lg font-black tracking-wide">ADD NEW JOB</h2>
            <p className="text-xs font-semibold text-white/75">Choose type, name the job, and save.</p>
          </div>
          <button onClick={props.onClose} className="rounded-full bg-white/15 p-2 hover:bg-white/25">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-3 gap-2">
            {(["pending", "running", "finished"] as const).map((t) => (
              <button
                key={t}
                onClick={() => props.onChangeType(t)}
                className={`rounded-lg border-2 px-2 py-2.5 text-xs font-extrabold uppercase tracking-wider transition ${
                  props.addType === t
                    ? t === "pending"
                      ? "border-[#e30613] bg-[#e30613] text-white"
                      : t === "running"
                        ? "border-black bg-yellow-300 text-black"
                        : "border-[#00a651] bg-[#00a651] text-white"
                    : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-widest text-slate-500">
              Job Name
            </label>
            <input
              autoFocus
              value={props.addName}
              onChange={(e) => props.onChangeName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && props.onSubmit()}
              placeholder="Enter job name"
              className="w-full rounded-lg border-2 border-slate-200 px-3 py-2.5 text-sm font-bold uppercase outline-none focus:border-[#1e4fa3]"
            />
          </div>

          {props.addType === "pending" && (
            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-widest text-slate-500">
                Section
              </label>
              <select
                value={props.addSection}
                onChange={(e) => props.onChangeSection(e.target.value)}
                className="w-full rounded-lg border-2 border-slate-200 px-3 py-2.5 text-sm font-bold outline-none focus:border-[#1e4fa3]"
              >
                {PENDING_SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          {props.addType === "running" && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-widest text-slate-500">
                  Location / Machine
                </label>
                <select
                  value={props.addLocation}
                  onChange={(e) => props.onChangeLocation(e.target.value)}
                  className="w-full rounded-lg border-2 border-slate-200 px-3 py-2.5 text-sm font-bold outline-none focus:border-[#1e4fa3]"
                >
                  {LOCATIONS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 flex justify-between text-xs font-extrabold uppercase tracking-widest text-slate-500">
                  <span>Progress</span>
                  <span className="text-slate-900">{props.addProgress}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={props.addProgress}
                  onChange={(e) => props.onChangeProgress(parseInt(e.target.value, 10))}
                  className="w-full"
                />
              </div>
            </>
          )}

          {props.addType === "finished" && (
            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-widest text-slate-500">
                Quantity (PS) — optional
              </label>
              <input
                type="number"
                min={0}
                value={props.addQty}
                onChange={(e) => props.onChangeQty(e.target.value)}
                placeholder="e.g. 2500"
                className="w-full rounded-lg border-2 border-slate-200 px-3 py-2.5 text-sm font-bold outline-none focus:border-[#00a651]"
              />
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              onClick={props.onClose}
              className="flex-1 rounded-lg border-2 border-slate-200 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={props.onSubmit}
              disabled={!props.addName.trim()}
              className="flex-1 rounded-lg bg-black py-2.5 text-sm font-extrabold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              Add Job
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

type ResetConfirmModalProps = {
  open: boolean;
  totalJobs: number;
  isCloud: boolean;
  onClose: () => void;
  onBackup: () => void;
  onConfirm: () => void;
};

export function ResetConfirmModal({
  open,
  totalJobs,
  isCloud,
  onClose,
  onBackup,
  onConfirm,
}: ResetConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-slideUp w-full max-w-md overflow-hidden rounded-2xl border-[3px] border-black bg-white shadow-[8px_8px_0_#0f172a]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-[#e30613] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5" />
            <h2 className="font-display text-lg font-black tracking-wide">CLEAR ENTIRE BOARD?</h2>
          </div>
          <button onClick={onClose} className="rounded-full bg-white/15 p-1.5 hover:bg-white/25">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <p className="text-sm font-semibold text-slate-700">
            This will remove all <span className="font-black text-slate-900">{totalJobs}</span> jobs from Pending,
            Running, and Finished{isCloud ? " for everyone on the team" : ""} and reset the date to today (
            {todayCode()}).
          </p>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
            {isCloud
              ? "Jobs are archived (soft-deleted) in the cloud database for safety. Download a JSON Backup too if needed."
              : "Tip: Click Backup first if you want a saved copy of today's board before clearing."}
          </p>
          <div className="flex gap-2">
            <button
              onClick={onBackup}
              className="flex items-center justify-center gap-1.5 rounded-lg border-2 border-slate-200 px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" /> Backup
            </button>
            <button
              onClick={onClose}
              className="flex-1 rounded-lg border-2 border-slate-200 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              className="flex-1 rounded-lg bg-[#e30613] py-2.5 text-sm font-extrabold text-white hover:bg-red-700"
            >
              Clear Board
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
