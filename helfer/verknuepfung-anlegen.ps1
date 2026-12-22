# Legt auf dem Desktop die Verknüpfung „Claude-Helfer (Zeigerleser)“ an. Ein Doppelklick startet den Helfer in einem
# eigenen Fenster, unabhängig von anderen Programmen. Einmal ausführen: Rechtsklick auf diese Datei, „Mit PowerShell ausführen“.
$ziel = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Claude-Helfer (Zeigerleser).lnk'
$v = (New-Object -ComObject WScript.Shell).CreateShortcut($ziel)
$v.TargetPath = Join-Path $PSScriptRoot 'Claude-Helfer.cmd'
$v.WorkingDirectory = $PSScriptRoot
$v.IconLocation = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe,0"
$v.Description = 'Startet den Claude-Helfer für den Zeigerleser'
$v.Save()
Write-Host "Verknüpfung angelegt: $ziel"
