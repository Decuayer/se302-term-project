# Installation

Exam Scheduler is a single Windows program. It needs **no** Node.js, database, server, internet connection or administrator rights.

## Requirements

|                  |                                                                     |
| ---------------- | ------------------------------------------------------------------- |
| Operating system | Windows 10 or Windows 11, 64-bit                                    |
| Display          | Minimum window size `1024 × 700` (scales cleanly to `1920 × 1080+`) |
| Disk space       | A few hundred MB                                                    |
| Rights           | A normal user account (no administrator rights)                     |
| Network          | None; the app works fully offline                                   |

## Download

Both files are attached to the **[latest release](https://github.com/Decuayer/se302-term-project/releases/latest)** (`v1.1.0`, 19.12.2026):

| File                                                                                                                                             | Size    | Use                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------- |
| [`Exam-Scheduler-Setup-1.1.0.exe`](https://github.com/Decuayer/se302-term-project/releases/download/v1.1.0/Exam-Scheduler-Setup-1.1.0.exe)       | ~123 MB | **Recommended.** Installs for the current user, with Start menu and desktop shortcuts |
| [`Exam-Scheduler-1.1.0-portable.exe`](https://github.com/Decuayer/se302-term-project/releases/download/v1.1.0/Exam-Scheduler-1.1.0-portable.exe) | ~110 MB | Runs without installing, for example from a USB stick                                 |

The release notes are in the [changelog](https://github.com/Decuayer/se302-term-project/blob/main/CHANGELOG.md).

## Install with the installer

1. Double-click **`Exam-Scheduler-Setup-1.1.0.exe`**.
2. If Windows shows **"Windows protected your PC"**, click **More info**, then **Run anyway** (see [SmartScreen](#smartscreen) below).
3. The installer runs in one click: there are no pages to go through. It installs for the current user only, so no administrator prompt appears.
4. Exam Scheduler starts when the installation finishes. Later, open it from the **Start menu** or the **Exam Scheduler** shortcut on the desktop.

## Run the portable version

1. Save **`Exam-Scheduler-1.1.0-portable.exe`** anywhere, for example in Documents or on a USB stick.
2. Double-click it. The first start takes a few seconds longer, because the program unpacks itself.
3. Nothing is installed; delete the file to remove it.

## SmartScreen

The release files are **not code-signed**, which is normal for a university project. Windows SmartScreen therefore warns about an "unrecognized app" the first time:

1. Click **More info**.
2. Check that the publisher line shows _Unknown publisher_ and the file is the one you downloaded from this repository's Releases page.
3. Click **Run anyway**.

Windows remembers the choice for that file.

## First start

- On first launch, a skippable **Welcome dialog** offers a 7-step guided tour using temporary **`DEMO DATA`** previews so you can see real-looking timetables without touching your own files. Press **Esc** or **Skip for now** to jump straight in; you can replay the tour anytime from **Help > Show Product Tour** or the **Show the tour again** button on the Help page.
- The app opens on **Home**, in Turkish. Switch to English with **EN** at the bottom of the sidebar; the choice is kept.
- Click **Get Started** for the step-by-step setup wizard, or open **Import Data** (`Ctrl+O`) directly. The instructor's sample files are in the repository's [`data/`](https://github.com/Decuayer/se302-term-project/tree/main/data) folder.
- The illustrated offline **User Guide** is always available with **F1** or **Help > User Guide**.

Continue with the **[User Guide](User-Guide)**.

## Where settings are kept

Your Settings (priorities, period, slot labels, export options), the window size and the language are saved in the app's user data folder, `%APPDATA%\Exam Scheduler\`. Imported files and generated schedules are kept only while the app is open, so export what you want to keep.

## Update or uninstall

- **Update:** run the installer of the newer version; it replaces the old one.
- **Uninstall:** Windows **Settings > Apps > Installed apps > Exam Scheduler > Uninstall**. To remove the saved settings too, delete `%APPDATA%\Exam Scheduler\` afterwards.

## Troubleshooting

| Problem                                       | What to do                                                                                                                                          |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Windows protected your PC"                   | Click **More info** > **Run anyway** (see above).                                                                                                   |
| The installer or portable file does not start | Check that Windows is 64-bit (**Settings > System > About > System type**).                                                                         |
| An antivirus program blocks the file          | Allow it, or download it again from the Releases page; the file name must match exactly.                                                            |
| The window stays empty                        | Close the app and start it again; if it persists, [open an issue](https://github.com/Decuayer/se302-term-project/issues) with your Windows version. |

To build the app yourself, see **[Development](Development)**.
