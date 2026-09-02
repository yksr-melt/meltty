import blessed from "neo-blessed";
import { execFile } from "node:child_process";

import type { ProcessInfo, TTYInfo } from "../process/types";
import { getProcessCwd } from "../process/scanner";

import type { Theme } from "./theme";

export interface TTYDetailView {
  close: () => void;
  update: (tty: TTYInfo | undefined) => void;
  resize: () => void;
}

function formatMemory(rss: number): string {
  if (rss < 1024) {
    return `${rss} KB`;
  }

  return `${Math.round(rss / 1024)} MB`;
}

function commandLabel(process: ProcessInfo): string {
  return process.displayCommand;
}

function processLines(tty: TTYInfo): string[] {
  if (tty.processes.length === 0) {
    return ["No processes."];
  }

  return tty.processes.map((process) => {
    const pid = String(process.pid).padEnd(8);
    const ppid = String(process.ppid).padEnd(8);
    const cpu = `${process.cpu.toFixed(1)}%`.padEnd(8);
    const memory = formatMemory(process.rss).padEnd(10);
    const ttyName = process.tty.padEnd(12);

    return `${pid}${ppid}${cpu}${memory}${ttyName}${commandLabel(process)}`;
  });
}

function primaryPid(tty: TTYInfo): number | undefined {
  return (tty.mainProcesses[0] ?? tty.processes[0])?.pid;
}

function buildLines(
  tty: TTYInfo | undefined,
  cwd: string | undefined,
  message?: string
): string[] {
  if (!tty) {
    return [
      "TTY no longer exists",
      "",
      "Controls",
      "------------------------------------------------------------",
      "q / Esc   Close",
    ];
  }

  const lines = [
    `TTY       : ${tty.tty}`,
    `Status    : ${tty.status}`,
    `Directory : ${cwd ?? "(unknown)"}`,
    `Processes : ${tty.processCount}`,
    `CPU       : ${tty.cpu.toFixed(1)}%`,
    `Memory    : ${formatMemory(tty.rss)}`,
    "",
    "Processes",
    "------------------------------------------------------------",
    "PID     PPID    CPU     Memory    TTY         Command",
    ...processLines(tty),
    "",
    "Controls",
    "------------------------------------------------------------",
    "q / Esc   Close",
    "c         Copy information",
  ];

  if (message) {
    lines.push("", message);
  }

  return lines;
}

function buildCopyText(
  tty: TTYInfo | undefined,
  cwd: string | undefined
): string {
  if (!tty) {
    return "TTY no longer exists";
  }

  const lines = [
    `TTY       : ${tty.tty}`,
    `Status    : ${tty.status}`,
    `Directory : ${cwd ?? "(unknown)"}`,
    `Processes : ${tty.processCount}`,
    "",
  ];

  for (const process of tty.processes) {
    lines.push(
      `PID ${process.pid}`.padEnd(13) +
        process.displayCommand
    );
  }

  return lines.join("\n");
}

export function showTTYDetail(
  screen: any,
  tty: TTYInfo,
  theme: Theme,
  onClose: () => void
): TTYDetailView {
  const box = blessed.box({
    parent: screen,
    top: 1,
    left: 2,
    width: "100%-4",
    height: "100%-2",
    label: ` ${tty.tty} `,
    border: {
      type: "line",
    },
    keys: true,
    vi: true,
    scrollable: true,
    alwaysScroll: true,
    style: {
      fg: theme.fg,
      bg: theme.bg,
      border: {
        fg: theme.border,
      },
      label: {
        fg: theme.header,
      },
    },
  });

  let currentTTY: TTYInfo | undefined = tty;
  let closed = false;
  let cwd: string | undefined;
  let cwdPid: number | undefined;

  function render(message?: string) {
    const lines = buildLines(currentTTY, cwd, message);
    box.setLabel(` ${currentTTY?.tty ?? tty.tty} `);
    box.setContent(lines.join("\n"));
    screen.render();
  }

  function refreshCwd() {
    const pid = currentTTY ? primaryPid(currentTTY) : undefined;

    if (pid === cwdPid) {
      return;
    }

    cwdPid = pid;
    cwd = undefined;

    if (pid === undefined) {
      return;
    }

    void getProcessCwd(pid).then((resolved) => {
      if (closed || cwdPid !== pid) {
        return;
      }

      cwd = resolved;
      render();
    });
  }

  function close() {
    if (closed) {
      return;
    }

    closed = true;
    box.destroy();
    onClose();
  }

  function copy() {
    const text = buildCopyText(currentTTY, cwd);

    const child = execFile("pbcopy");

    let handled = false;

    child.stdin?.write(text);
    child.stdin?.end();

    child.on("error", () => {
      if (handled) {
        return;
      }

      handled = true;
      render("Failed to copy to clipboard");
    });

    child.on("close", (code) => {
      if (handled) {
        return;
      }

      handled = true;

      if (code === 0) {
        render("[ copied to clipboard ]");
      } else {
        render("Failed to copy to clipboard");
      }
    });
  }

  /*
   * 詳細画面の q は
   * meltty終了ではなく詳細画面を閉じる。
   */
  box.key("q", close);
  box.key("escape", close);
  box.key("c", copy);

  box.focus();
  refreshCwd();
  render();

  return {
    close,
    update(nextTTY: TTYInfo | undefined) {
      currentTTY = nextTTY;
      refreshCwd();
      render();
    },
    resize() {
      render();
    },
  };
}
