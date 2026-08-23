# meltty

[English](https://github.com/yksr-melt/meltty/blob/master/README.md) | [日本語](https://github.com/yksr-melt/meltty/blob/master/ja_README.md)
> A local TUI for watching TTYs and the processes attached to them on macOS.

meltty is designed for developers who keep multiple terminal sessions open and want a live view of which TTY owns which process.

## Features

* Live TTY and process monitoring
* Process information grouped by TTY
* Automatic periodic refresh
* Interactive TUI
* Detailed TTY view
* Process termination
* Terminal window focusing
* Configurable update interval and display options
* Multiple built-in themes
* Clipboard support via `pbcopy`
* Fully local operation

## Requirements

* macOS
* Node.js 22 or later
* An ANSI-compatible terminal, such as Terminal.app or iTerm2

Clipboard copy uses the macOS `pbcopy` command.

## Installation

Install meltty from npm:

```sh
npm install -g meltty
```

Then run:

```sh
meltty
```

### From Source

Clone the repository and install the dependencies:

```sh
git clone https://github.com/yksr-melt/meltty.git
cd meltty
npm install
npm run build
npm start
```

## Usage

Start meltty with:

```sh
meltty
```

The main screen displays the TTYs currently in use and the processes attached to them.

The process list is automatically refreshed according to the configured update interval.

## Keybindings

### Main Screen

| Key            | Action              |
| -------------- | ------------------- |
| `↑` / `k`      | Move up             |
| `↓` / `j`      | Move down           |
| `Enter`        | Open TTY detail     |
| `s`            | Open settings       |
| `r`            | Refresh immediately |
| `:`            | Enter command mode  |
| `q` / `Ctrl+C` | Quit meltty         |

### TTY Detail

| Key         | Action                                       |
| ----------- | -------------------------------------------- |
| `q` / `Esc` | Close detail                                 |
| `c`         | Copy the current TTY detail to the clipboard |

## Commands

Press `:` to enter command mode.

| Command                       | Action                                       |
| ----------------------------- | -------------------------------------------- |
| `:s` / `:settings`            | Open settings                                |
| `:q` / `:quit`                | Quit meltty                                  |
| `:help`                       | Show help                                    |
| `:refresh`                    | Refresh immediately                          |
| `:k` / `:kill`                | Kill the primary process on the selected TTY |
| `:k <pid>`                    | Kill a process by PID                        |
| `:tm` / `:terminalmove [tty]` | Focus the terminal window for a TTY          |

## Settings

Settings are saved to:

```text
~/.config/meltty/settings.json
```

Available options:

* **Update interval**

  * `250ms`
  * `500ms`
  * `1000ms`
  * `2000ms`
  * `5000ms`
* **Theme**

  * Default
  * Dark
  * Light
  * High Contrast
* Show shell processes
* Show login processes
* Show full command
* Compact mode

## Process Display

meltty identifies its own process and displays it as `meltty` instead of showing the underlying `node` or `tsx` command.

macOS login and shell processes such as:

```text
login -pfl ...
-zsh
```

are classified separately so they do not hide the application or runtime process that matters most.

## Development

Install dependencies:

```sh
npm install
```

Run the development version:

```sh
npm run dev
```

Build the project:

```sh
npm run build
```

Run the built version:

```sh
npm start
```

## Platform

meltty is currently designed specifically for **macOS**.

It relies on macOS-specific functionality such as `pbcopy` and terminal window management, so Linux and Windows are not currently supported.

## License

See the [LICENSE](LICENSE) file for details.
