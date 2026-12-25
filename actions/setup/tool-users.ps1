# Prints each process that runs a program or a script from the folder, as "name (pid)".
# A script such as an npm tool runs in node.exe, so only its command line names the folder.
param([Parameter(Mandatory)][string]$Path)

$folder = [IO.Path]::GetFullPath($Path).TrimEnd('\') + '\'
$inside = { param($text) $text -and $text.Replace('/', '\').IndexOf($folder, [StringComparison]::OrdinalIgnoreCase) -ge 0 }
Get-CimInstance Win32_Process |
  Where-Object { $_.ProcessId -ne $PID -and ((& $inside $_.ExecutablePath) -or (& $inside $_.CommandLine)) } |
  ForEach-Object { "$($_.Name) ($($_.ProcessId))" }
