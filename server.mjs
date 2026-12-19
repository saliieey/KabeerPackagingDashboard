import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_PORT = Number(process.env.PORT || 4173);
const HOST = "127.0.0.1";
const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
const MAX_DAILY_BACKUPS = 30;

function todayCode() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(2);
  return `${dd}-${mm}-${yy}`;
}

function isoDateKey() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function emptyBoardState() {
  return {
    version: 1,
    pending: [],
    running: [],
    finished: [],
    boardDate: todayCode(),
    updatedAt: null,
  };
}

function sanitizeBoard(input) {
  if (!input || typeof input !== "object") return null;
  if (!Array.isArray(input.pending) || !Array.isArray(input.running) || !Array.isArray(input.finished)) {
    return null;
  }

  const pending = input.pending
    .filter((j) => j && typeof j.id === "string" && typeof j.name === "string" && typeof j.section === "string")
    .map((j) => ({
      id: j.id,
      name: j.name,
      section: j.section,
    }));

  const running = input.running
    .filter((j) => j && typeof j.id === "string" && typeof j.name === "string" && typeof j.location === "string")
    .map((j) => ({
      id: j.id,
      name: j.name,
      location: j.location,
      progress: Number.isFinite(Number(j.progress)) ? Math.max(0, Math.min(100, Math.round(Number(j.progress)))) : 0,
    }));

  const finished = input.finished
    .filter((j) => j && typeof j.id === "string" && typeof j.name === "string")
    .map((j) => {
      const parsedQty = j.qty === null || j.qty === undefined || j.qty === "" ? null : Number(j.qty);
      return {
        id: j.id,
        name: j.name,
        qty: parsedQty !== null && Number.isFinite(parsedQty) && parsedQty >= 0 ? Math.round(parsedQty) : null,
        delivered: Boolean(j.delivered),
      };
    });

  const boardDate =
    typeof input.boardDate === "string" && input.boardDate.trim()
      ? input.boardDate.trim().toUpperCase().slice(0, 20)
      : todayCode();

  return {
    version: 1,
    pending,
    running,
    finished,
    boardDate,
    updatedAt: new Date().toISOString(),
  };
}

export function createBoardStore(rootDir = __dirname) {
  const dataDir = path.join(rootDir, "data");
  const backupsDir = path.join(dataDir, "backups");
  const dataFile = path.join(dataDir, "production-board.json");
  const backupFile = path.join(dataDir, "production-board.bak.json");
  const tmpFile = path.join(dataDir, "production-board.json.tmp");

  function ensureDirs() {
    fs.mkdirSync(backupsDir, { recursive: true });
  }

  function atomicWrite(targetPath, jsonText) {
    const tempPath = targetPath === dataFile ? tmpFile : `${targetPath}.tmp`;
    fs.writeFileSync(tempPath, jsonText, "utf8");
    fs.renameSync(tempPath, targetPath);
  }

  function pruneOldBackups() {
    try {
      const files = fs
        .readdirSync(backupsDir)
        .filter((f) => /^production-board-\d{4}-\d{2}-\d{2}\.json$/.test(f))
        .sort();
      while (files.length > MAX_DAILY_BACKUPS) {
        const oldest = files.shift();
        if (oldest) fs.unlinkSync(path.join(backupsDir, oldest));
      }
    } catch {
      // Non-fatal backup pruning error
    }
  }

  function readJsonFile(filePath) {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    const clean = sanitizeBoard(parsed);
    if (!clean) return null;
    clean.updatedAt = typeof parsed.updatedAt === "string" ? parsed.updatedAt : null;
    return clean;
  }

  let pendingRecoveryNotice = false;

  function read() {
    ensureDirs();
    if (!fs.existsSync(dataFile)) {
      const initial = emptyBoardState();
      atomicWrite(dataFile, JSON.stringify(initial, null, 2));
      return { state: initial, recoveredFromBackup: false };
    }

    try {
      const state = readJsonFile(dataFile);
      if (state) {
        const notice = pendingRecoveryNotice;
        pendingRecoveryNotice = false;
        return { state, recoveredFromBackup: notice };
      }
    } catch {
      // Fall through to backup recovery
    }

    if (fs.existsSync(backupFile)) {
      try {
        const recovered = readJsonFile(backupFile);
        if (recovered) {
          atomicWrite(dataFile, JSON.stringify(recovered, null, 2));
          pendingRecoveryNotice = true;
          return { state: recovered, recoveredFromBackup: true };
        }
      } catch {
        // Fall through to empty state
      }
    }

    const fallback = emptyBoardState();
    atomicWrite(dataFile, JSON.stringify(fallback, null, 2));
    return { state: fallback, recoveredFromBackup: false };
  }

  function write(input) {
    ensureDirs();
    const clean = sanitizeBoard(input);
    if (!clean) {
      throw new Error("Invalid production board payload.");
    }

    const serialized = JSON.stringify(clean, null, 2);

    // Keep previous valid state as a safety backup before overwriting
    if (fs.existsSync(dataFile)) {
      try {
        fs.copyFileSync(dataFile, backupFile);
      } catch {
        // Continue with atomic write even if backup copy fails
      }
    }

    atomicWrite(dataFile, serialized);

    // Save a daily snapshot so work can be restored if needed
    const dailyPath = path.join(backupsDir, `production-board-${isoDateKey()}.json`);
    try {
      atomicWrite(dailyPath, serialized);
      pruneOldBackups();
    } catch {
      // Non-fatal daily snapshot error
    }

    return clean;
  }

  return { dataFile, read, write };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

export async function handleApiRequest(req, res, store) {
  const url = new URL(req.url || "/", `http://${HOST}`);

  if (url.pathname === "/api/health" && req.method === "GET") {
    sendJson(res, 200, {
      ok: true,
      app: "kabeer-packaging-board",
      storage: "local-file",
      dataFile: "data/production-board.json",
    });
    return true;
  }

  if (url.pathname === "/api/board" && req.method === "GET") {
    try {
      const { state, recoveredFromBackup } = store.read();
      sendJson(res, 200, { ...state, recoveredFromBackup, dataFile: "data/production-board.json" });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : "Failed to read saved board." });
    }
    return true;
  }

  if (url.pathname === "/api/board" && req.method === "PUT") {
    try {
      const raw = await readRequestBody(req);
      const parsed = JSON.parse(raw);
      const saved = store.write(parsed);
      sendJson(res, 200, { ok: true, updatedAt: saved.updatedAt, dataFile: "data/production-board.json" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save board.";
      const status = msg === "Payload too large" ? 413 : 400;
      sendJson(res, status, { ok: false, error: msg });
    }
    return true;
  }

  return false;
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function startServer() {
  const distDir = path.join(__dirname, "dist");
  const store = createBoardStore(__dirname);

  // Ensure data file exists on boot
  store.read();

  const server = http.createServer(async (req, res) => {
    try {
      const handled = await handleApiRequest(req, res, store);
      if (handled) return;

      const url = new URL(req.url || "/", `http://${HOST}:${DEFAULT_PORT}`);
      let reqPath = decodeURIComponent(url.pathname);
      if (reqPath === "/") reqPath = "/index.html";

      const resolved = path.resolve(distDir, "." + reqPath);
      if (!resolved.startsWith(distDir)) {
        res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Forbidden");
        return;
      }

      let fileToServe = resolved;
      if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
        fileToServe = path.join(distDir, "index.html");
      }

      if (!fs.existsSync(fileToServe)) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Build not found. Please run `npm run build` first.");
        return;
      }

      const ext = path.extname(fileToServe).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      res.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600",
      });
      fs.createReadStream(fileToServe).pipe(res);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(err instanceof Error ? err.message : "Internal Server Error");
    }
  });

  server.on("error", (err) => {
    if (err && err.code === "EADDRINUSE") {
      console.log(`Kabeer Production Board is already running at http://${HOST}:${DEFAULT_PORT}`);
      process.exit(0);
    }
    console.error("Failed to start Kabeer Production Board server:", err);
    process.exit(1);
  });

  server.listen(DEFAULT_PORT, HOST, () => {
    console.log("=====================================================");
    console.log("  Kabeer Packaging SPC - Production Board");
    console.log(`  App URL  : http://${HOST}:${DEFAULT_PORT}`);
    console.log(`  Saved to : ${store.dataFile}`);
    console.log("  Keep this window minimized while using the board.");
    console.log("=====================================================");
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}
