# Bedient supabase/sicherung.mjs. Anleitung: docs/sicherung.md
# Windows verschlüsselt Schlüssel und Passwort mit dem eigenen Benutzerkonto. Auf einem anderen Rechner sind sie wertlos.
param(
  [ValidateSet("einrichten", "sichern", "zurueckspielen")] [string] $Befehl = "sichern",
  [string] $Datei,
  [switch] $Ergaenzen,
  [string] $Einstellungen = "$HOME\.health-tracker\sicherung.xml"
)
$ErrorActionPreference = "Stop"

function ConvertTo-PlainText([securestring] $Secret) { [Net.NetworkCredential]::new("", $Secret).Password }

if ($Befehl -eq "einrichten") {
  $neu = @{
    Url      = Read-Host "Adresse von health-echt (https://....supabase.co)"
    Key      = Read-Host "Secret Key von health-echt" -AsSecureString
    Passwort = Read-Host "Passwort der Sicherung, aus dem Passwortmanager" -AsSecureString
    Ordner   = Read-Host "Ordner für die Sicherungen, außerhalb des Repos"
  }
  New-Item -ItemType Directory -Force -Path $neu.Ordner, (Split-Path $Einstellungen) | Out-Null
  $neu | Export-Clixml -Path $Einstellungen
  Write-Host "Gespeichert. Jetzt einmal sichern: .\supabase\sicherung.ps1"
  exit 0
}

try {
  if ($Befehl -eq "sichern") {
    if (-not (Test-Path $Einstellungen)) { throw "Zuerst einrichten: .\supabase\sicherung.ps1 einrichten" }
    $werte = Import-Clixml -Path $Einstellungen
    $argumente = @("sichern", $werte.Ordner)
  }
  else {
    # Fragt das Ziel jedes Mal ab, damit nichts aus Versehen in health-echt landet.
    $werte = @{
      Url      = Read-Host "Adresse des ZIELS, zum Üben health-test (https://....supabase.co)"
      Key      = Read-Host "Secret Key des Ziels" -AsSecureString
      Passwort = Read-Host "Passwort der Sicherung" -AsSecureString
    }
    $argumente = @("zurueckspielen", (Resolve-Path $Datei).Path)
    if ($Ergaenzen) { $argumente += "--ergaenzen" }
  }
  $env:SUPABASE_URL = $werte.Url
  $env:SUPABASE_SECRET_KEY = ConvertTo-PlainText $werte.Key
  $env:SICHERUNG_PASSWORT = ConvertTo-PlainText $werte.Passwort
  & node "$PSScriptRoot\sicherung.mjs" @argumente
  if ($LASTEXITCODE -ne 0) { throw "Fehlgeschlagen, die Meldung steht oben." }
}
catch {
  Write-Host $_.Exception.Message -ForegroundColor Red
  # Beim wöchentlichen Lauf schaut niemand ins Fenster, deshalb zusätzlich ein Hinweis auf dem Bildschirm.
  if ($Befehl -eq "sichern" -and $env:SICHERUNG_OHNE_FENSTER -ne "1") {
    (New-Object -ComObject WScript.Shell).Popup("Die Sicherung des Health Trackers ist fehlgeschlagen. Bitte von Hand starten, siehe docs/sicherung.md.", 0, "Health Tracker", 48) | Out-Null
  }
  exit 1
}
finally {
  Remove-Item Env:SUPABASE_URL, Env:SUPABASE_SECRET_KEY, Env:SICHERUNG_PASSWORT -ErrorAction SilentlyContinue
}
