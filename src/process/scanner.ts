import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import type {
  ProcessCategory,
  ProcessInfo,
  TTYInfo,
} from "./types";

const execFileAsync = promisify(execFile);

const shellNames = new Set([
  "bash",
  "csh",
  "fish",
  "ksh",
  "sh",
  "tcsh",
  "zsh",
]);

const runtimeNames = new Set([
  "bun",
  "cargo",
  "deno",
  "go",
  "java",
  "node",
  "npm",
  "npx",
  "pnpm",
  "python",
  "python3",
  "ruby",
  "rustc",
  "tsx",
  "yarn",
]);

const utilityNames = new Set([
  "awk",
  "cat",
  "find",
  "grep",
  "less",
  "ls",
  "man",
  "more",
  "pbcopy",
  "ps",
  "sed",
  "tail",
  "tee",
  "top",
  "watch",
]);

const categoryPriority: Record<ProcessCategory, number> = {
  application: 0,
  runtime: 1,
  utility: 2,
  shell: 3,
  login: 4,
};

function commandParts(command: string): string[] {
  return command.trim().split(/\s+/).filter(Boolean);
}

function basenameToken(token: string): string {
  return path.basename(token.replace(/^["']|["']$/g, ""));
}

function commandName(command: string): string {
  const first = commandParts(command)[0] ?? "";
  return basenameToken(first).replace(/^-/, "");
}

function shellFromLoginCommand(command: string): string | undefined {
  const loginShell = command.match(/exec\s+-la\s+([^\s]+)\s+/);

  if (loginShell?.[1]) {
    return loginShell[1].replace(/^-/, "");
  }

  const shellPath = command.match(/\/bin\/([a-z]+)\b/);

  if (shellPath?.[1] && shellNames.has(shellPath[1])) {
    return shellPath[1];
  }

  return undefined;
}

function classifyCommand(command: string): ProcessCategory {
  const trimmed = command.trim();
  const name = commandName(trimmed);

  if (
    trimmed.startsWith("login ") ||
    trimmed === "login" ||
    basenameToken(commandParts(trimmed)[0] ?? "") === "login"
  ) {
    return "login";
  }

  if (shellNames.has(name)) {
    return "shell";
  }

  if (runtimeNames.has(name)) {
    return "runtime";
  }

  if (utilityNames.has(name)) {
    return "utility";
  }

  return "application";
}

function shortenPathToken(token: string): string {
  const clean = token.replace(/^["']|["']$/g, "");

  if (!clean.includes("/")) {
    return token;
  }

  if (clean.includes("/node_modules/.bin/")) {
    return path.basename(clean);
  }

  if (clean.startsWith("/")) {
    return path.basename(clean);
  }

  return clean;
}

function shortenCommand(command: string): string {
  const parts = commandParts(command);

  if (parts.length === 0) {
    return "";
  }

  const [first, ...rest] = parts;

  return [
    shortenPathToken(first),
    ...rest.map((part) => shortenPathToken(part)),
  ].join(" ");
}

function displayCommand(
  command: string,
  category: ProcessCategory
): string {
  if (category === "login") {
    const shell = shellFromLoginCommand(command);
    return shell ? `${shell} session` : "login session";
  }

  if (category === "shell") {
    return commandName(command);
  }

  return shortenCommand(command);
}

function looksLikeMelttyCommand(command: string): boolean {
  return /[/\\]meltty[/\\](?:dist[/\\]index\.js|src[/\\]index\.ts)\b/.test(
    command
  );
}

function melttyProcessInfo(
  pid: number,
  ppid: number,
  tty: string,
  rss: number,
  cpu: number
): ProcessInfo {
  return {
    pid,
    ppid,
    tty,
    rss,
    cpu,
    command: "meltty",
    displayCommand: "meltty",
    category: "application",
  };
}

interface RawProcess {
  pid: number;
  ppid: number;
  tty: string;
  rss: number;
  cpu: number;
  command: string;
}

function parseRawLine(line: string): RawProcess | null {
  const match = line.match(
    /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+([\d.]+)\s+(.*)$/
  );

  if (!match) {
    return null;
  }

  const command = match[6].trim();

  if (!command) {
    return null;
  }

  return {
    pid: Number(match[1]),
    ppid: Number(match[2]),
    tty: match[3],
    rss: Number(match[4]),
    cpu: Number(match[5]),
    command,
  };
}

/**
 * Processes launched via a dev loader (npm run dev -> tsx -> meltty, or a
 * transpile helper spawned by meltty itself) are meltty in disguise, not
 * separate applications. Walk the process tree from meltty's own pid to
 * find them all: every descendant (children meltty itself spawned, direct
 * or indirect), plus every non-shell ancestor up to the terminal's shell.
 */
function findMelttyFamily(processes: RawProcess[]): Set<number> {
  const byPid = new Map<number, RawProcess>();
  const childrenByPpid = new Map<number, number[]>();

  for (const proc of processes) {
    byPid.set(proc.pid, proc);

    if (!childrenByPpid.has(proc.ppid)) {
      childrenByPpid.set(proc.ppid, []);
    }
    childrenByPpid.get(proc.ppid)!.push(proc.pid);
  }

  const family = new Set<number>([process.pid]);

  const queue = [process.pid];
  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const childPid of childrenByPpid.get(current) ?? []) {
      if (!family.has(childPid)) {
        family.add(childPid);
        queue.push(childPid);
      }
    }
  }

  let ancestorPid = byPid.get(process.pid)?.ppid;
  while (ancestorPid !== undefined) {
    const ancestor = byPid.get(ancestorPid);

    if (!ancestor) {
      break;
    }

    const category = classifyCommand(ancestor.command);

    if (category === "shell" || category === "login") {
      break;
    }

    family.add(ancestor.pid);
    ancestorPid = ancestor.ppid;
  }

  for (const proc of processes) {
    if (looksLikeMelttyCommand(proc.command)) {
      family.add(proc.pid);
    }
  }

  return family;
}

export async function getProcessCwd(
  pid: number
): Promise<string | undefined> {
  try {
    const { stdout } = await execFileAsync("lsof", [
      "-a",
      "-p",
      String(pid),
      "-d",
      "cwd",
      "-Fn",
    ]);

    const line = stdout
      .split("\n")
      .find((entry) => entry.startsWith("n"));

    return line ? line.slice(1) : undefined;
  } catch {
    return undefined;
  }
}

export async function scanProcesses(): Promise<ProcessInfo[]> {
  const psPromise = execFileAsync("ps", [
    "-axo",
    "pid=,ppid=,tty=,rss=,%cpu=,command=",
  ]);
  const psPid = psPromise.child.pid;
  const { stdout } = await psPromise;

  const rawProcesses = stdout
    .split("\n")
    .map(parseRawLine)
    .filter(
      (raw): raw is RawProcess =>
        raw !== null &&
        raw.pid !== psPid &&
        raw.tty !== "??" &&
        raw.tty !== "?"
    );

  const melttyFamily = findMelttyFamily(rawProcesses);

  return rawProcesses.map((raw) => {
    if (melttyFamily.has(raw.pid)) {
      return melttyProcessInfo(raw.pid, raw.ppid, raw.tty, raw.rss, raw.cpu);
    }

    const category = classifyCommand(raw.command);

    return {
      pid: raw.pid,
      ppid: raw.ppid,
      tty: raw.tty,
      rss: raw.rss,
      cpu: raw.cpu,
      command: raw.command,
      displayCommand: displayCommand(raw.command, category),
      category,
    };
  });
}

export async function scanTTYs(): Promise<TTYInfo[]> {
  const processes = await scanProcesses();

  const ttyMap = new Map<string, ProcessInfo[]>();

  for (const process of processes) {
    if (!ttyMap.has(process.tty)) {
      ttyMap.set(process.tty, []);
    }

    ttyMap.get(process.tty)!.push(process);
  }

  return [...ttyMap.entries()]
    .sort(([a], [b]) =>
      a.localeCompare(b, undefined, {
        numeric: true,
      })
    )
    .map(([tty, processes]) => {
      const sortedProcesses = [...processes].sort(
        (a, b) => a.pid - b.pid
      );

      const prioritized = [...sortedProcesses].sort((a, b) => {
        const priority =
          categoryPriority[a.category] - categoryPriority[b.category];

        if (priority !== 0) {
          return priority;
        }

        return a.pid - b.pid;
      });

      const seenLabels = new Set<string>();
      const mainProcesses: ProcessInfo[] = [];

      for (const candidate of prioritized) {
        if (seenLabels.has(candidate.displayCommand)) {
          continue;
        }

        seenLabels.add(candidate.displayCommand);
        mainProcesses.push(candidate);

        if (mainProcesses.length === 3) {
          break;
        }
      }

      const cpu = sortedProcesses.reduce(
        (sum, process) => sum + process.cpu,
        0
      );

      const rss = sortedProcesses.reduce(
        (sum, process) => sum + process.rss,
        0
      );

      const active = sortedProcesses.some(
        (process) =>
          process.category === "application" ||
          process.category === "runtime" ||
          process.category === "utility"
      );

      return {
        tty,
        processes: sortedProcesses,
        processCount: sortedProcesses.length,
        rss,
        cpu,
        active,
        status: active ? "Active" : "Idle",
        mainProcesses,
      };
    });
}
