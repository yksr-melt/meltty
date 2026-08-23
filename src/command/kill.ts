import type { ProcessInfo, TTYInfo } from "../process/types";

const categoryPriority = [
  "application",
  "runtime",
  "utility",
  "shell",
] as const;

export interface KillTarget {
  pid: number;
  label: string;
  tty: string;
}

export function resolveKillTarget(
  ttys: TTYInfo[],
  selectedTTY: string | undefined,
  pidArg?: string
): KillTarget | { error: string } {
  if (pidArg) {
    const pid = Number(pidArg);

    if (!Number.isInteger(pid) || pid <= 0) {
      return { error: `Invalid PID: ${pidArg}` };
    }

    if (pid === process.pid) {
      return { error: "Cannot kill meltty itself" };
    }

    for (const tty of ttys) {
      const matched = tty.processes.find((entry) => entry.pid === pid);

      if (matched) {
        return {
          pid,
          label: matched.displayCommand,
          tty: tty.tty,
        };
      }
    }

    return { error: `Process not found: ${pid}` };
  }

  if (!selectedTTY) {
    return { error: "No TTY selected" };
  }

  const tty = ttys.find((entry) => entry.tty === selectedTTY);

  if (!tty) {
    return { error: `TTY not found: ${selectedTTY}` };
  }

  const target = pickPrimaryProcess(tty);

  if (!target) {
    return { error: `No killable process on ${selectedTTY}` };
  }

  return {
    pid: target.pid,
    label: target.displayCommand,
    tty: tty.tty,
  };
}

function pickPrimaryProcess(
  tty: TTYInfo
): ProcessInfo | undefined {
  const candidates = tty.processes.filter(
    (entry) =>
      entry.pid !== process.pid &&
      entry.displayCommand !== "meltty" &&
      entry.category !== "login"
  );

  for (const category of categoryPriority) {
    const match = candidates.find(
      (entry) => entry.category === category
    );

    if (match) {
      return match;
    }
  }

  return undefined;
}

export function killProcess(pid: number): void {
  process.kill(pid, "SIGTERM");
}
