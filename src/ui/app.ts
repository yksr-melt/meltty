import blessed from "neo-blessed";
import os from "node:os";

import { parseCommand } from "../command/parser";
import {
  killProcess,
  resolveKillTarget,
} from "../command/kill";
import {
  focusTTY,
  resolveTerminalMoveTTY,
} from "../command/terminal-move";
import { scanTTYs } from "../process/scanner";
import type {
  MelttySettings,
  TTYInfo,
} from "../process/types";

import {
  formatTTYHeader,
  formatTTYList,
} from "./process-list";
import {
  showTTYDetail,
  type TTYDetailView,
} from "./detail";
import { showSettings } from "./settings";
import { showConfirm } from "./confirm";
import { resolveTheme } from "./theme";
import { sparkline } from "./graph";

type Overlay =
  | "none"
  | "detail"
  | "settings"
  | "command"
  | "help"
  | "confirm";

export function createApp(settings: MelttySettings) {
  const screen = blessed.screen({
    smartCSR: true,
    title: "meltty",
    fullUnicode: true,
    cursor: {
      artificial: true,
    },
  });

  const header = blessed.text({
    parent: screen,
    top: 0,
    left: 1,
    width: "100%-2",
    height: 1,
    tags: false,
  });

  const graphBox = blessed.box({
    parent: screen,
    top: 2,
    left: 1,
    width: "100%-2",
    height: 4,
    tags: false,
    border: {
      type: "line",
    },
  });

  const list = blessed.list({
    parent: screen,
    top: 6,
    left: 1,
    width: "100%-2",
    height: "100%-8",
    keys: true,
    vi: true,
    mouse: true,
    tags: false,
    border: {
      type: "line",
    },
  });

  const footer = blessed.box({
    parent: screen,
    bottom: 0,
    left: 1,
    width: "100%-2",
    height: 1,
    tags: false,
  });

  let currentTTYs: TTYInfo[] = [];
  let overlay: Overlay = "none";
  let selectedDetailTTY: string | undefined;
  let detailView: TTYDetailView | undefined;
  let timer: NodeJS.Timeout | undefined;
  let scanInFlight = false;
  let stopped = false;
  let statusMessage = "";
  let refreshPaused = false;
  let commandSelectionTTY: string | undefined;

  const cpuCores = os.cpus().length || 1;
  const historyLimit = 300;
  const cpuHistory: number[] = [];
  const memHistory: number[] = [];

  function sampleUsage(ttys: TTYInfo[]) {
    const totalCpu = ttys.reduce((sum, tty) => sum + tty.cpu, 0);
    const totalRssKB = ttys.reduce((sum, tty) => sum + tty.rss, 0);
    const memPercent = ((totalRssKB * 1024) / os.totalmem()) * 100;

    cpuHistory.push(totalCpu);
    memHistory.push(memPercent);

    if (cpuHistory.length > historyLimit) {
      cpuHistory.shift();
    }

    if (memHistory.length > historyLimit) {
      memHistory.shift();
    }
  }

  function graphContentWidth(): number {
    return Math.max(10, contentWidth() - 2);
  }

  function renderGraph() {
    const theme = resolveTheme(settings.theme, settings.themeOverrides);

    graphBox.style = {
      fg: theme.fg,
      bg: theme.bg,
      border: {
        fg: theme.border,
      },
    };

    const width = graphContentWidth();
    const sparkWidth = Math.max(5, width - 11);
    const latestCpu = cpuHistory[cpuHistory.length - 1] ?? 0;
    const latestMem = memHistory[memHistory.length - 1] ?? 0;

    const cpuLine = `CPU ${sparkline(
      cpuHistory,
      sparkWidth,
      cpuCores * 100
    )} ${`${latestCpu.toFixed(1)}%`.padStart(6)}`;

    const memLine = `MEM ${sparkline(
      memHistory,
      sparkWidth,
      100
    )} ${`${latestMem.toFixed(1)}%`.padStart(6)}`;

    graphBox.setContent(`${cpuLine}\n${memLine}`);
  }

  function pauseRefresh() {
    refreshPaused = true;

    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  function resumeRefresh() {
    refreshPaused = false;

    if (!timer && !stopped) {
      restartTimer();
    }
  }

  function blocksRefresh(): boolean {
    return (
      overlay === "confirm" ||
      overlay === "command"
    );
  }

  function contentWidth(): number {
    return Math.max(20, Number(screen.width) - 2);
  }

  function selectedTTYName(): string | undefined {
    return currentTTYs[list.selected]?.tty;
  }

  function footerText(): string {
    const controls =
      "Enter detail  s settings  r refresh  : command  :h help  q quit  Ctrl+C quit";

    return statusMessage
      ? ` ${statusMessage} `
      : ` ${controls} `;
  }

  function setStatus(message: string) {
    if (blocksRefresh()) {
      return;
    }

    const theme = resolveTheme(settings.theme, settings.themeOverrides);

    statusMessage = message;
    footer.style = {
      fg: theme.warning,
      bg: theme.bg,
    };
    footer.setContent(footerText());
    screen.render();
  }

  function clearStatus() {
    if (blocksRefresh()) {
      return;
    }

    const theme = resolveTheme(settings.theme, settings.themeOverrides);

    statusMessage = "";
    footer.style = {
      fg: theme.fg,
      bg: theme.bg,
    };
    footer.setContent(footerText());
  }

  function applyTheme() {
    const theme = resolveTheme(settings.theme, settings.themeOverrides);

    screen.style = {
      fg: theme.fg,
      bg: theme.bg,
    };

    header.style = {
      fg: theme.header,
      bg: theme.bg,
    };

    footer.style = {
      fg: statusMessage ? theme.warning : theme.fg,
      bg: theme.bg,
    };

    list.style = {
      fg: theme.fg,
      bg: theme.bg,

      border: {
        fg: theme.border,
      },

      item: {
        fg: theme.fg,
        bg: theme.bg,
      },

      selected: {
        fg: theme.selectedFg,
        bg: theme.selectedBg,
      },

      scrollbar: {
        fg: theme.fg,
        bg: theme.bg,
      },
    };

    header.setContent(
      formatTTYHeader(contentWidth(), settings)
    );
    footer.setContent(footerText());
    renderGraph();
  }

  function renderList(preferredTTY?: string) {
    header.setContent(
      formatTTYHeader(contentWidth(), settings)
    );
    renderGraph();

    list.setItems(
      formatTTYList(
        currentTTYs,
        contentWidth(),
        settings
      )
    );

    if (currentTTYs.length === 0) {
      list.select(0);
      screen.render();
      return;
    }

    const ttyToSelect = preferredTTY ?? selectedTTYName();
    const nextIndex = ttyToSelect
      ? currentTTYs.findIndex((tty) => tty.tty === ttyToSelect)
      : -1;

    if (nextIndex >= 0) {
      list.select(nextIndex);
    } else {
      list.select(
        Math.min(
          Math.max(0, list.selected),
          currentTTYs.length - 1
        )
      );
    }

    screen.render();
  }

  function hideMain() {
    list.keys = false;
    list.vi = false;
    header.hide();
    graphBox.hide();
    list.hide();
    footer.hide();
  }

  function showMain(preferredTTY?: string) {
    header.show();
    graphBox.show();
    list.show();
    footer.show();
    list.keys = true;
    list.vi = true;
    renderList(preferredTTY);
    list.focus();
  }

  function updateData(ttys: TTYInfo[]) {
    const previousSelection =
      selectedDetailTTY ?? selectedTTYName();

    currentTTYs = ttys;

    if (detailView) {
      const detailTTY = currentTTYs.find(
        (tty) => tty.tty === selectedDetailTTY
      );
      detailView.update(detailTTY);
      return;
    }

    if (overlay !== "none") {
      return;
    }

    renderList(previousSelection);
  }

  async function refresh() {
    if (scanInFlight || stopped || refreshPaused || blocksRefresh()) {
      return;
    }

    scanInFlight = true;

    try {
      const ttys = await scanTTYs();
      scanInFlight = false;
      sampleUsage(ttys);

      if (refreshPaused || blocksRefresh()) {
        currentTTYs = ttys;
        return;
      }

      clearStatus();
      updateData(ttys);
    } catch {
      scanInFlight = false;

      if (!refreshPaused && !blocksRefresh()) {
        setStatus("Failed to scan processes");
      }
    }
  }

  function restartTimer() {
    if (refreshPaused || blocksRefresh()) {
      return;
    }
    if (timer) {
      clearInterval(timer);
    }

    timer = setInterval(() => {
      void refresh();
    }, settings.updateInterval);
  }

  function quit() {
    stopped = true;

    if (timer) {
      clearInterval(timer);
    }

    screen.destroy();
    process.exit(0);
  }

  function openDetail() {
    if (overlay !== "none") {
      return;
    }

    const tty = currentTTYs[list.selected];

    if (!tty) {
      return;
    }

    selectedDetailTTY = tty.tty;
    overlay = "detail";
    hideMain();

    detailView = showTTYDetail(
      screen,
      tty,
      resolveTheme(settings.theme, settings.themeOverrides),
      () => {
        const closedTTY = selectedDetailTTY;
        detailView = undefined;
        selectedDetailTTY = undefined;
        overlay = "none";
        showMain(closedTTY);
      }
    );
  }

  function openSettings() {
    if (overlay !== "none") {
      return;
    }

    const selectedTTY = selectedTTYName();
    const previousInterval = settings.updateInterval;

    overlay = "settings";
    hideMain();

    showSettings(
      screen,
      settings,
      (newSettings) => {
        Object.assign(settings, newSettings);
        overlay = "none";
        applyTheme();

        if (settings.updateInterval !== previousInterval) {
          restartTimer();
        }

        showMain(selectedTTY);
        setStatus("Settings updated");
      }
    );
  }

  function dismissCommandBox(commandBox: any) {
    commandBox.destroy();
  }

  function restoreMainView(preferredTTY?: string) {
    overlay = "none";
    footer.show();
    resumeRefresh();
    showMain(preferredTTY ?? commandSelectionTTY);
    commandSelectionTTY = undefined;
  }

  function closeCommand(commandBox: any) {
    dismissCommandBox(commandBox);
    restoreMainView();
  }

  function openHelp() {
    if (overlay !== "none") {
      return;
    }

    const theme = resolveTheme(settings.theme, settings.themeOverrides);
    overlay = "help";

    const help = blessed.box({
      parent: screen,
      top: "center",
      left: "center",
      width: "70%",
      height: 13,
      label: " Help ",
      border: {
        type: "line",
      },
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
      content: [
        "Commands",
        "------------------------------------------------------------",
        ":s, :settings   Open settings",
        ":q, :quit       Quit meltty",
        ":help, :h       Show this help",
        ":refresh        Refresh immediately",
        ":k, :kill       Kill process on selected TTY",
        ":k <pid>        Kill process by PID",
        ":tm, :terminalmove [tty]",
        "                Focus terminal window",
        "",
        "Keys",
        "------------------------------------------------------------",
        "j/k or arrows   Move selection",
        "Enter           Open TTY detail",
        "Ctrl+C / q      Quit meltty",
        "q / Esc         Close overlays",
      ].join("\n"),
    });

    function closeHelp() {
      help.destroy();
      overlay = "none";
      list.focus();
      screen.render();
    }

    help.key("q", closeHelp);
    help.key("escape", closeHelp);
    help.focus();
    screen.render();
  }

  function runKillCommand(args: string[]) {
    const selectedTTY =
      commandSelectionTTY ?? selectedTTYName();

    const result = resolveKillTarget(
      currentTTYs,
      selectedTTY,
      args[0]
    );

    if ("error" in result) {
      restoreMainView(selectedTTY);
      setStatus(result.error);
      return;
    }

    overlay = "confirm";
    pauseRefresh();

    showConfirm(
      screen,
      resolveTheme(settings.theme, settings.themeOverrides),
      `Kill PID ${result.pid} (${result.label}) on ${result.tty}?`,
      (confirmed) => {
        const ttyToRestore = selectedTTY;

        overlay = "none";
        commandSelectionTTY = undefined;
        footer.show();
        resumeRefresh();
        showMain(ttyToRestore);

        if (!confirmed) {
          return;
        }

        try {
          killProcess(result.pid);
          setStatus(`Sent SIGTERM to PID ${result.pid}`);
          void refresh();
        } catch {
          setStatus(`Failed to kill PID ${result.pid}`);
        }
      }
    );
  }

  async function runTerminalMoveCommand(args: string[]) {
    const result = resolveTerminalMoveTTY(
      currentTTYs,
      selectedTTYName(),
      args[0]
    );

    if (typeof result !== "string") {
      setStatus(result.error);
      return;
    }

    try {
      await focusTTY(result);
      setStatus(`Focused terminal for ${result}`);
    } catch {
      setStatus(`Failed to focus terminal for ${result}`);
    }
  }

  function runCommand(input: string, commandBox: any) {
    const command = parseCommand(input);

    dismissCommandBox(commandBox);

    switch (command.type) {
      case "empty":
        restoreMainView();
        return;

      case "quit":
        overlay = "none";
        quit();
        return;

      case "settings":
        overlay = "none";
        openSettings();
        return;

      case "refresh":
        screen.alloc();
        restoreMainView();
        void refresh();
        return;

      case "help":
        restoreMainView();
        openHelp();
        return;

      case "kill":
        // Make sure to handle the kill command properly without blocking UI
        runKillCommand(command.args);
        return;

      case "terminalmove":
        restoreMainView();
        void runTerminalMoveCommand(command.args);
        return;

      case "unknown":
        restoreMainView();
        setStatus(`Unknown command: ${command.name}`);
        return;
    }
  }

  function openCommand() {
    if (overlay !== "none") {
      return;
    }

    commandSelectionTTY = selectedTTYName();

    const theme = resolveTheme(settings.theme, settings.themeOverrides);
    overlay = "command";
    pauseRefresh();
    footer.hide();

    const commandBox = blessed.textbox({
      parent: screen,
      bottom: 1,
      left: 2,
      width: "100%-4",
      height: 3,
      label: " Command ",
      border: {
        type: "line",
      },
      keys: true,
      mouse: true,
      inputOnFocus: true,
      style: {
        fg: theme.fg,
        bg: theme.bg,
        border: {
          fg: theme.header,
        },
        label: {
          fg: theme.header,
        },
      },
    });

    commandBox.setValue(":");
    commandBox.key("escape", () => closeCommand(commandBox));
    commandBox.key("C-c", () => closeCommand(commandBox));
    commandBox.key("enter", () => {
      const value =
        typeof commandBox.getValue === "function"
          ? commandBox.getValue()
          : commandBox.value;

      runCommand(String(value ?? ""), commandBox);
    });
    commandBox.focus();
    screen.render();
  }

  screen.key(["C-c"], () => {
    if (overlay === "command" || overlay === "confirm") {
      return;
    }

    quit();
  });

  screen.key(["q"], () => {
    if (overlay !== "none") {
      return;
    }

    quit();
  });

  screen.key(["enter"], () => {
    openDetail();
  });

  screen.key(["s"], () => {
    openSettings();
  });

  screen.key(["r"], () => {
    if (overlay !== "none") {
      return;
    }

    screen.alloc();
    void refresh();
  });

  screen.key([":"], () => {
    openCommand();
  });

  function hardRedraw() {
    // Forces a full, non-differential repaint. neo-blessed's own resize
    // handler already does this, but under some terminal/multiplexer
    // setups a resize (or other desync) leaves stale cells on screen that
    // never get overwritten again; alloc() clears the diff buffer so the
    // next render draws every cell from scratch.
    screen.alloc();

    if (detailView) {
      const detailTTY = currentTTYs.find(
        (tty) => tty.tty === selectedDetailTTY
      );
      detailView.resize();
      detailView.update(detailTTY);
      return;
    }

    if (overlay !== "none") {
      screen.render();
      return;
    }

    applyTheme();
    renderList();
  }

  screen.on("resize", () => {
    hardRedraw();
  });

  function start() {
    applyTheme();
    renderList();
    list.focus();
    restartTimer();
    void refresh();
  }

  return {
    screen,
    start,
    refresh,
    stop: quit,
  };
}
