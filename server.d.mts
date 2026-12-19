import type { IncomingMessage, ServerResponse } from "node:http";

export interface BoardStore {
  dataFile: string;
  read: () => { state: unknown; recoveredFromBackup: boolean };
  write: (input: unknown) => unknown;
}

export function createBoardStore(rootDir?: string): BoardStore;
export function handleApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  store: BoardStore
): Promise<boolean>;
