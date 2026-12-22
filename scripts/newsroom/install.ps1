# Windows x64, per user. Reuse the installed WebView2 runtime and .NET Framework compiler.
[CmdletBinding()]
param([switch]$Open)
$ErrorActionPreference = 'Stop'
# cmd.exe can inherit a PowerShell 7 module path that hides Get-FileHash from Windows PowerShell.
function Get-NewsroomDigest([string]$Path) {
    $sha = [Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::OpenRead($Path)
    try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
    finally { $stream.Dispose(); $sha.Dispose() }
}
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$homeDir = Join-Path $env:LOCALAPPDATA 'Khazendar\Newsroom'
$exe = Join-Path $homeDir 'KhazendarNewsroom.exe'
$source = Join-Path $PSScriptRoot 'Newsroom.cs'
$icon = Join-Path $homeDir 'Newsroom.ico'
$node = (Get-Command node.exe).Source
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$version = '1.0.3537.50'
$digest = '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA'
$lib = Join-Path $homeDir 'Microsoft.Web.WebView2.Core.dll'
$forms = Join-Path $homeDir 'Microsoft.Web.WebView2.WinForms.dll'
$loader = Join-Path $homeDir 'WebView2Loader.dll'
$marker = Join-Path $homeDir 'build.txt'
$build = "$version $(Get-NewsroomDigest $source) $(Get-NewsroomDigest $PSCommandPath)"
# Start menu, desktop and the Khazendar folder each get a shortcut to the app itself: opened from one of them, no
# console window comes up (the owner, 2026-12-20: "why does the news room app still run via cmd?"). This script, and
# OPEN_CONTROL_ROOM.cmd around it, is only the installer and updater.
$shortcuts = @(
    (Join-Path ([Environment]::GetFolderPath('Programs')) 'Khazendar Newsroom.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Khazendar Newsroom.lnk'),
    (Join-Path $root 'Khazendar Newsroom.lnk')
)
New-Item -ItemType Directory -Force -Path $homeDir | Out-Null
if (-not (Test-Path -LiteralPath (Join-Path $root 'node_modules\yaml'))) { throw 'Run npm ci in the Khazendar folder first.' }
if (-not (Test-Path -LiteralPath (Join-Path $root 'public\fonts\amiri-arabic-700.woff2'))) {
    & $node (Join-Path $root 'scripts\copy-fonts.mjs')
    if ($LASTEXITCODE) { throw 'Could not prepare newsroom fonts.' }
}
$missing = @($lib, $loader, $forms, $exe, $marker) | Where-Object { -not (Test-Path -LiteralPath $_) }
$stale = $missing -or (Get-Content -LiteralPath $marker -Raw).Trim() -ne $build
# Open already: show it and leave the update for the next start from here. Refusing had sent the owner to the
# browser version, in a console window.
if ($stale -and $Open -and (Get-Process -Name KhazendarNewsroom -ErrorAction SilentlyContinue) -and (Test-Path -LiteralPath $exe)) {
    Start-Process -FilePath $exe -WorkingDirectory $root
    exit 0
}
if ($stale) {
    if (Get-Process -Name KhazendarNewsroom -ErrorAction SilentlyContinue) { throw 'Close Khazendar Newsroom before updating it.' }
    # The WebView2 libraries are fetched only when missing or of another version: a change to the app alone is a rebuild.
    $current = @($lib, $forms, $loader) | Where-Object { (Test-Path -LiteralPath $_) -and [Diagnostics.FileVersionInfo]::GetVersionInfo($_).FileVersion -eq $version }
    if ($current.Count -lt 3) {
        $zip = Join-Path ([IO.Path]::GetTempPath()) ("khazendar-" + [Guid]::NewGuid().ToString() + ".zip")
        try {
            $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
            Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip -TimeoutSec 60
            if ((Get-NewsroomDigest $zip) -ne $digest) { throw 'Unexpected WebView2 package. Installation stopped.' }
            Add-Type -AssemblyName System.IO.Compression.FileSystem
            $package = [IO.Compression.ZipFile]::OpenRead($zip)
            try {
                foreach ($target in @($lib, $forms, $loader)) {
                    $folder = if ($target -eq $loader) { 'build/native/x64/' } else { 'lib/net462/' }
                    $entry = $package.GetEntry($folder + [IO.Path]::GetFileName($target))
                    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
                }
            } finally { $package.Dispose() }
        } finally { if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip } }
    }

    # Use the existing square touch icon as the one PNG entry of a Windows icon.
    $png = [IO.File]::ReadAllBytes((Join-Path $root 'public\apple-touch-icon.png'))
    $size = [byte]$png[19]
    $header = [byte[]](0,0,1,0,1,0,$size,$size,0,0,1,0,32,0)
    [IO.File]::WriteAllBytes($icon, $header + [BitConverter]::GetBytes([int]$png.Length) + [byte[]](22,0,0,0) + $png)
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ "/out:$exe" "/win32icon:$icon" "/reference:$lib" "/reference:$forms" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll $source
    if ($LASTEXITCODE) { throw 'The Windows app could not be built.' }
    [IO.File]::WriteAllText($marker, $build)
}
[IO.File]::WriteAllText((Join-Path $homeDir 'workspace.txt'), $root)
[IO.File]::WriteAllText((Join-Path $homeDir 'node.txt'), $node)
$shell = New-Object -ComObject WScript.Shell
foreach ($shortcut in $shortcuts) {
    $link = $shell.CreateShortcut($shortcut)
    $link.TargetPath = $exe
    $link.WorkingDirectory = $root
    $link.IconLocation = "$exe,0"
    $link.Description = 'Open the Khazendar editorial desk'
    $link.Save()
}
if ($Open) { Start-Process -FilePath $exe -WorkingDirectory $root }
else { Write-Output "Installed $exe" }
