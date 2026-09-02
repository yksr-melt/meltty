import type { ThemeOverrides } from "../ui/theme";

export type ProcessCategory =
  | "shell"
  | "login"
  | "application"
  | "runtime"
  | "utility";

export interface ProcessInfo {
  pid: number;
  ppid: number;
  tty: string;
  rss: number;
  cpu: number;
  command: string;
  displayCommand: string;
  category: ProcessCategory;
}

export interface TTYInfo {
  tty: string;
  processes: ProcessInfo[];
  processCount: number;
  rss: number;
  cpu: number;
  active: boolean;
  status: "Active" | "Idle";
  mainProcesses: ProcessInfo[];
}

export interface MelttySettings {
  updateInterval: number;
  theme: string;
  themeOverrides: ThemeOverrides;
  showShellProcesses: boolean;
  showLoginProcesses: boolean;
  showFullCommand: boolean;
  compactMode: boolean;
}
