# meltty

meltty is a local TUI for watching TTYs and the processes attached to them on macOS.

It is designed for developers who keep multiple terminal sessions open and want a live view of which TTY owns which process.

## Requirements

- macOS
- Node.js 22+
- ANSI-compatible terminal, such as Terminal.app or iTerm2

Clipboard copy uses `pbcopy`.

## Install

```sh
npm install
npm run build
```

## Run

Development:

```sh
npm run dev
```

Built output:

```sh
npm run build
npm start
```

## Keys

- `Up` / `k`: move up
- `Down` / `j`: move down
- `Enter`: open TTY detail
- `s`: open settings
- `r`: refresh immediately
- `:`: command mode
- `q` / `Ctrl+C`: quit from the main list

In the detail screen:

- `q` / `Esc`: close detail
- `c`: copy the current TTY detail to the clipboard

## Commands

- `:s`, `:settings`: open settings
- `:q`, `:quit`: quit meltty
- `:help`: show help
- `:refresh`: refresh immediately
- `:k`, `:kill`: kill the primary process on the selected TTY
- `:k <pid>`: kill a process by PID
- `:tm`, `:terminalmove [tty]`: focus the terminal window for a TTY

Settings are saved to `~/.config/meltty/settings.json`.

- Update interval: `250ms`, `500ms`, `1000ms`, `2000ms`, `5000ms`
- Theme: `Default`, `Dark`, `Light`, `High Contrast`
- Show shell processes
- Show login processes
- Show full command
- Compact mode

## Process Display

meltty labels its own process as `meltty` instead of showing the underlying `node` or `tsx` command.

macOS login and shell processes such as `login -pfl ...` and `-zsh` are classified separately so they do not hide the application or runtime process that matters most.
