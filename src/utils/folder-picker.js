import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';

const execAsync = promisify(exec);

/**
 * Opens a native OS folder selection dialog (macOS Finder, Windows Explorer, or Linux Zenity).
 * Returns the selected directory path, or null if cancelled.
 *
 * @param {string} [promptMessage='Select Project Folder:']
 * @returns {Promise<string | null>}
 */
export async function pickFolderWithNativeDialog(promptMessage = 'Select Project Folder:') {
  const platform = os.platform();

  if (platform === 'darwin') {
    // macOS AppleScript native Finder folder selection dialog
    const script = `osascript -e 'POSIX path of (choose folder with prompt "${promptMessage}")'`;
    try {
      const { stdout } = await execAsync(script);
      const selected = stdout.trim();
      // AppleScript adds a trailing slash; remove it for clean path handling
      return selected ? selected.replace(/\/$/, '') : null;
    } catch {
      // User cancelled dialog or closed it
      return null;
    }
  }

  if (platform === 'win32') {
    const script = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $dialog = New-Object System.Windows.Forms.FolderBrowserDialog; $dialog.Description = '${promptMessage}'; if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dialog.SelectedPath }"`;
    try {
      const { stdout } = await execAsync(script);
      const selected = stdout.trim();
      return selected || null;
    } catch {
      return null;
    }
  }

  // Linux (zenity or kdialog)
  try {
    const { stdout } = await execAsync(`zenity --file-selection --directory --title="${promptMessage}"`);
    const selected = stdout.trim();
    return selected || null;
  } catch {
    return null;
  }
}
