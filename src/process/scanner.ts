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

function isMelttyProcess(pid: number, command: string): boolean {
  if (pid === process.pid) {
    return true;
  }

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

function parsePSLine(line: string): ProcessInfo | null {
  const match = line.match(
    /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+([\d.]+)\s+(.*)$/
  );

  if (!match) {
    return null;
  }

  const pid = Number(match[1]);
  const ppid = Number(match[2]);
  const tty = match[3];
  const rss = Number(match[4]);
  const cpu = Number(match[5]);
  const command = match[6].trim();

  if (!command) {
    return null;
  }

  if (isMelttyProcess(pid, command)) {
    return melttyProcessInfo(pid, ppid, tty, rss, cpu);
  }

  const category = classifyCommand(command);

  return {
    pid,
    ppid,
    tty,
    rss,
    cpu,
    command,
    displayCommand: displayCommand(command, category),
    category,
  };
}

export async function scanProcesses(): Promise<ProcessInfo[]> {
  const { stdout } = await execFileAsync("ps", [
    "-axo",
    "pid=,ppid=,tty=,rss=,%cpu=,command=",
  ]);

  return stdout
    .split("\n")
    .map(parsePSLine)
    .filter(
      (process): process is ProcessInfo =>
        process !== null &&
        process.tty !== "??" &&
        process.tty !== "?"
    );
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

      const mainProcesses = [...sortedProcesses]
        .sort((a, b) => {
          const priority =
            categoryPriority[a.category] -
            categoryPriority[b.category];

          if (priority !== 0) {
            return priority;
          }

          return b.cpu - a.cpu || b.rss - a.rss;
        })
        .slice(0, 3);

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
