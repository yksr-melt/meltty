import type {
  MelttySettings,
  ProcessInfo,
  TTYInfo,
} from "../process/types";

function truncate(
  value: string,
  width: number
): string {
  if (width <= 0) {
    return "";
  }

  if (value.length <= width) {
    return value.padEnd(width);
  }

  if (width <= 3) {
    return value.slice(0, width);
  }

  return value.slice(0, width - 3) + "...";
}

function formatMemory(rss: number): string {
  if (rss < 1024) {
    return `${rss} KB`;
  }

  return `${Math.round(rss / 1024)} MB`;
}

function visibleProcesses(
  processes: ProcessInfo[],
  settings: MelttySettings
): ProcessInfo[] {
  return processes.filter((process) => {
    if (
      process.category === "shell" &&
      !settings.showShellProcesses
    ) {
      return false;
    }

    if (
      process.category === "login" &&
      !settings.showLoginProcesses
    ) {
      return false;
    }

    return true;
  });
}

function commandLabel(
  process: ProcessInfo,
  settings: MelttySettings
): string {
  return settings.showFullCommand
    ? process.command
    : process.displayCommand;
}

function processSummary(
  tty: TTYInfo,
  settings: MelttySettings
): string {
  const visible = visibleProcesses(
    tty.mainProcesses,
    settings
  );

  if (visible.length === 0) {
    return tty.processCount === 0 ? "(idle)" : "(shell/login only)";
  }

  return visible
    .map((process) => commandLabel(process, settings))
    .filter(Boolean)
    .join(", ");
}

export function formatTTYHeader(
  width: number,
  settings: MelttySettings
): string {
  const ttyWidth = 12;
  const countWidth = settings.compactMode ? 5 : 10;
  const cpuWidth = settings.compactMode ? 7 : 8;
  const memoryWidth = settings.compactMode ? 8 : 10;
  const statusWidth = settings.compactMode ? 8 : 10;
  const commandWidth = Math.max(
    settings.compactMode ? 12 : 20,
    width -
      ttyWidth -
      countWidth -
      cpuWidth -
      memoryWidth -
      statusWidth
  );

  return (
    truncate("TTY", ttyWidth) +
    truncate("PROC", countWidth) +
    truncate("PROCESS", commandWidth) +
    truncate("CPU", cpuWidth) +
    truncate("MEM", memoryWidth) +
    "STATUS"
  );
}

export function formatTTYList(
  ttys: TTYInfo[],
  width: number,
  settings: MelttySettings
): string[] {
  if (ttys.length === 0) {
    return ["No TTYs found"];
  }

  const ttyWidth = 12;
  const countWidth = settings.compactMode ? 5 : 10;
  const cpuWidth = settings.compactMode ? 7 : 8;
  const memoryWidth = settings.compactMode ? 8 : 10;
  const statusWidth = settings.compactMode ? 8 : 10;
  const commandWidth = Math.max(
    settings.compactMode ? 12 : 20,
    width -
      ttyWidth -
      countWidth -
      cpuWidth -
      memoryWidth -
      statusWidth
  );

  return ttys.map((tty) => {
    return (
      truncate(tty.tty, 12) +
      truncate(String(tty.processCount), countWidth) +
      truncate(processSummary(tty, settings), commandWidth) +
      truncate(`${tty.cpu.toFixed(1)}%`, cpuWidth) +
      truncate(formatMemory(tty.rss), memoryWidth) +
      truncate(tty.status, statusWidth)
    );
  });
}
