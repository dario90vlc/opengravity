# Publicar Opengravity 0.4.0

Estado: **publicada** el 2027-01-01 (sustituida por la 0.4.1, que añade el icono
`edit` que faltaba y ajusta `engines.node`):
<https://github.com/dario90vlc/opengravity/releases/tag/v0.4.0>
Ver la release vigente en `docs/release-0.4.1.md`.

Commit y tag: `25aaaba` (`v0.4.0`), empujados a `origin`; la release tiene los
cinco assets de la tabla y sus `digest` de GitHub coinciden con los SHA-256
locales (`Opengravity-Setup-0.4.0.exe` `5238bbdb…`, `Opengravity-0.4.0.exe`
`417e2c1b…`).
Verificación: `npm test` en entorno limpio → **752 pruebas, 751 pasan, 0 fallan,
1 skip (WSL)**; `npm run verify:installer` → «entregable, con lo avisado a la
vista» e instalación/arranque/terminal/cierre/desinstalación NSIS en verde;
el portable `Opengravity-0.4.0.exe` arranca y carga la app (CDP).

## Ficheros que se suben a la release

| Fichero | Tamaño | SHA-256 |
|---|---|---|
| `release/Opengravity-Setup-0.4.0.exe` | 126,2 MiB (132 351 831 B) | `5238bbdb0a055cc794c2df4c9f392d60194f45ba25290c6f755cbb06ed7ebbb0` |
| `release/Opengravity-0.4.0.exe` | 114,5 MiB (120 058 352 B) | `417e2c1bfdee77e3ac06bc174575bbd26c40248c8339bb3b750e4254a39f2de3` |
| `release/Opengravity-Setup-0.4.0.exe.blockmap` | 135,6 KiB (138 826 B) | (diferencial del actualizador) |
| `release/latest.yml` | 351 B | feed de `electron-updater` (`size` 132 351 831, `sha512` `juZyInWpzTbA4ZL05EAR+yQnvw9u8rltz6anHgZEV0SePcQrAtAbbY4IDl7ZY0DRXHvNNOO51OWgI2AToUDanQ==`) |
| `release/SHA256SUMS.txt` | — | huellas de los dos `.exe` |

No se sube el artefacto antiguo de la 0.3.1 que sigue en `release/`.

## Pasos

Hechos:

1. Versión 0.4.0 en `package.json` y `package-lock.json`; CHANGELOG `[0.4.0] —
   2027-01-01` y README (en/es) con «What changed in 0.4.0».
2. `npm run dist` con Electron 44.13.4: genera `Opengravity-Setup-0.4.0.exe`,
   `Opengravity-0.4.0.exe`, su `.blockmap`, `latest.yml` y `release/win-unpacked`.
3. `npm run verify:installer`: comprueba entrega (dist contra src, asar, LICENSE,
   fuentes, huellas, `latest.yml`), instala en silencio en una carpeta temporal,
   arranca con CDP, verifica el selector «No Project», lanza un comando de
   terminal, cierra sin huérfanos y desinstala.
4. Push de `main` (`25aaaba`) y del tag `v0.4.0` a `origin`.
5. Release de GitHub creada como borrador, assets subidos con `curl` (la
   subida con `fetch` de Node caducó por `UND_ERR_HEADERS_TIMEOUT` a los 300 s)
   y publicada: `latest.yml` y `.blockmap` viajan en la release, que es lo que
   consulta el actualizador de la app instalada.
6. Comprobado después de subir: el `sha512`/`size` de `latest.yml` coinciden con
   el Setup y los `digest` de GitHub coinciden con `SHA256SUMS.txt` y con los
   SHA-256 locales de los cinco assets.

```bash
npm run verify:release
Get-FileHash .\release\Opengravity-Setup-0.4.0.exe -Algorithm SHA256
```

## Avisos para la release

- **Sin firma Authenticode**: Windows mostrará «editor desconocido». Es una
  decisión del proyecto; se publican las huellas para que cada cual compruebe
  lo que descarga (y el `.exe` portable también va sin firma).
- **El portable no se autoactualiza**: enlazar a la última release.
- **Electron 44.13.4 (Chromium 152)**: la app pide Windows 10 u 11 de 64 bits.
  Los módulos nativos siguen funcionando (`@lydell/node-pty` es N-API); el PTY
  se probó en vivo en una ventana de PowerShell.
- **Paridad con Antigravity 2.43.1** (`docs/analysis/antigravity-2.43.md` §9 y
  §10): permisos por ámbito y presets `VETTED`/`AUTO`/`NONE` editables desde
  Ajustes, Teamwork editable con modelos por rol, ejecución de notebooks
  (Python/JavaScript/Bash), Swarm/Battle Mode tras flag con aviso de coste,
  WSL «Conectar» con error legible (`WSL_UTF8=1`), hosts SSH guardados, iconos
  SVG corregidos. Ver `CHANGELOG.md` para la lista completa.

## Pendiente conocido (no bloquea la release)

- SSH contra un host real y WSL en ejecución: sin host ni virtualización en
  esta máquina (el test de WSL queda en skip).
- Sin probar actualización desatendida desde una instalación 0.3.1, macOS ni
  Linux.
- Endurecimiento no bloqueante: hooks PreToolUse ven el código del cuaderno en
  `__codigoCuaderno`; un `allow` de workspace prevalece sobre un `ask` global
  (el `deny` global no se levanta).
