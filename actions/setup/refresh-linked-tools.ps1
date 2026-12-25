# mise's own npm installer links packages under node_modules\.mise with true symlinks, and an
# elevated runner on Windows build 26300 can't follow them. mise install skips a tool already on
# disk, so this installs such a tool again, with MISE_NPM_PACKAGE_MANAGER=npm as plain folders.
# It looks at each installed tool, since a mise task can name a tool outside [tools].
# setup runs it under the shared install lock.
param([switch]$Elevated)

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$admin = [Security.Principal.WindowsBuiltInRole]::Administrator
if (-not $Elevated -and -not ([Security.Principal.WindowsPrincipal]$identity).IsInRole($admin)) {
  return
}

$json = & mise ls --installed --json
if ($LASTEXITCODE -ne 0) {
  Write-Output '::warning::mise ls failed, so old npm tools stay as they are'
  return
}
$installed = ($json -join "`n") | ConvertFrom-Json
foreach ($tool in $installed.PSObject.Properties | Where-Object { $_.Name -like 'npm:*' }) {
  foreach ($copy in $tool.Value) {
    if (-not $copy.install_path) { continue }
    $links = Join-Path $copy.install_path 'node_modules\.mise'
    if (-not (Test-Path -LiteralPath $links)) { continue }
    $name = "$($tool.Name)@$($copy.version)"
    # A forced install deletes files first, so it breaks a tool that another job runs right now.
    $users = @(& (Join-Path $PSScriptRoot 'tool-users.ps1') -Path (Split-Path $copy.install_path))
    if ($users.Count -gt 0) {
      Write-Output "::warning::$name stays as it is, in use by $($users -join ', ')"
      continue
    }
    Write-Output "Installing $name again, its links can't be read by an elevated runner"
    & mise install --force $name
    if ($LASTEXITCODE -ne 0) { Write-Output "::warning::$name was not replaced" }
  }
}
