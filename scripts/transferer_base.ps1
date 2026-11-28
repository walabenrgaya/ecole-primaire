# Copie la base en ligne (Render) vers une nouvelle base (ex. Neon).
# La base d'origine est seulement lue. Les adresses sont saisies au clavier (masquées) et ne sont pas enregistrées.
# Usage : powershell -ExecutionPolicy Bypass -File scripts\transferer_base.ps1
function Read-Url($texte) {
  $s = Read-Host $texte -AsSecureString
  [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)).Trim()
}
$bin = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin' | Sort-Object { [int]$_.Parent.Name } -Descending | Select-Object -First 1 -ExpandProperty FullName
if (-not $bin) { Write-Host 'PostgreSQL est introuvable sur cet ordinateur.'; exit 1 }

$source = Read-Url 'Adresse de la base Render (External Database URL)'
$cible = Read-Url 'Adresse de la nouvelle base (Neon)'
if ($source -notmatch '^postgres' -or $cible -notmatch '^postgres' -or $source -eq $cible) { Write-Host 'Adresses invalides ou identiques.'; exit 1 }

# Refuse d'ecrire dans une base qui contient deja des tables
$n = & "$bin\psql.exe" -At -d $cible -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public'"
if ($LASTEXITCODE -ne 0) { Write-Host 'Connexion a la nouvelle base impossible.'; exit 1 }
if ([int]$n -gt 0) { Write-Host "La nouvelle base contient deja $n tables : copie annulee."; exit 1 }

$dossier = Join-Path $env:USERPROFILE 'Sauvegardes_EduPilot'
New-Item -ItemType Directory -Force $dossier | Out-Null
$fichier = Join-Path $dossier ("edupilot_{0}.dump" -f (Get-Date -Format 'yyyyMMdd_HHmm'))
Write-Host '1/3 Sauvegarde de la base Render...'
& "$bin\pg_dump.exe" -d $source -Fc --no-owner --no-acl -n public -f $fichier
if ($LASTEXITCODE -ne 0) { Write-Host 'Sauvegarde impossible : rien n''a ete copie.'; exit 1 }

Write-Host '2/3 Copie vers la nouvelle base...'
# Pas de schema public a recreer ; tout ou rien
$liste = "$fichier.liste"
& "$bin\pg_restore.exe" -l $fichier | Where-Object { $_ -notmatch ' SCHEMA - public ' -and $_ -notmatch 'COMMENT - SCHEMA public' } | Set-Content -Encoding ascii $liste
& "$bin\pg_restore.exe" --no-owner --no-acl --single-transaction --exit-on-error -L $liste -d $cible $fichier
if ($LASTEXITCODE -ne 0) { Write-Host "Copie impossible (annulee). La sauvegarde reste dans $fichier"; exit 1 }

Write-Host '3/3 Verification...'
$sql = "SELECT (SELECT COUNT(*) FROM schools) || ' ecoles, ' || (SELECT COUNT(*) FROM users) || ' comptes, ' || (SELECT COUNT(*) FROM eleves) || ' eleves, ' || (SELECT COUNT(*) FROM notes) || ' notes'"
$a = & "$bin\psql.exe" -At -d $source -c $sql
$b = & "$bin\psql.exe" -At -d $cible -c $sql
Remove-Item -LiteralPath $liste -ErrorAction SilentlyContinue
Write-Host "Render : $a"
Write-Host "Neon   : $b"
if ($a -eq $b) { Write-Host 'COPIE REUSSIE.' } else { Write-Host 'ATTENTION : les totaux different, ne changez pas DATABASE_URL.' }
Write-Host "Sauvegarde conservee (donnees personnelles, ne pas partager) : $fichier"
