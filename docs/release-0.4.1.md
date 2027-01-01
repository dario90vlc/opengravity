# Publicar Opengravity 0.4.1

Estado: **artefactos listos y verificados**; pendiente crear la release de GitHub
y subir los assets (se hace a continuación con la API). `main` y el tag `v0.4.1`
se empujan a `origin`.

0.4.1 es la release vigente de la línea 0.4 (Electron 44.13.4 / Chromium 152) y
sustituye a la 0.4.0: añade el icono `edit` que faltaba (`data-icon="edit"` del
campo Reemplazar del buscador), amplía `test/icons.test.mjs` a todos los
`data-icon`, `Icon('…')` literales y rutas inline, y sube `engines.node` a
`>=22.12`.

Verificación: `npm test` en entorno limpio → **752 pruebas, 751 pasan, 0 fallan,
1 skip (WSL)**; `npm run dist` + `npm run verify:installer` → «entregable, con lo
avisado a la vista», instalación/arranque/terminal/cierre/desinstalación NSIS en
verde.

## Ficheros que se suben a la release

| Fichero | Tamaño | SHA-256 |
|---|---|---|
| `release/Opengravity-Setup-0.4.1.exe` | 126,2 MiB (132 352 188 B) | `87c8bb49f448c20c26a0d2797c047bad4626a5de61ad9b01b347b2ef447157e3` |
| `release/Opengravity-0.4.1.exe` | 114,5 MiB (120 059 481 B) | `8915a194d9339a951efb4ea16830b5ba28d6130591f2d2871629a8eadc54dddf` |
| `release/Opengravity-Setup-0.4.1.exe.blockmap` | 135,3 KiB (138 533 B) | (diferencial del actualizador) |
| `release/latest.yml` | 351 B | feed de `electron-updater` (`size` 132 352 188, `sha512` `Wy17pngM3XunjY7C5h45i/huzgToupRr13a8pJ5o2N3ubwROuvrZotB1GEg67O17eGoC30g8c1k4hkmG8kM4Tw==`) |
| `release/SHA256SUMS.txt` | — | huellas de los dos `.exe` |

No se suben los artefactos antiguos de 0.4.0 ni 0.3.1 que siguen en `release/`.

## Pasos

Hechos:

1. Versión 0.4.1 en `package.json` y `package-lock.json`; CHANGELOG `[0.4.1] —
   2027-01-01`, README (en/es) con «What changed in 0.4.1» y nombres de assets
   0.4.1.
2. `npm run dist` con Electron 44.13.4: genera `Opengravity-Setup-0.4.1.exe`,
   `Opengravity-0.4.1.exe`, su `.blockmap`, `latest.yml` y `release/win-unpacked`.
3. `npm run verify:installer`: entrega (dist contra src, asar 242 ficheros,
   LICENSE, fuentes, huellas, `latest.yml`), instalación silenciosa en carpeta
   temporal, arranque con CDP, selector «No Project», terminal con hijo real,
   cierre sin huérfanos y desinstalación limpia.
4. Push de `main` y del tag `v0.4.1` a `origin`.

Pendientes:

5. Crear la release de GitHub para el tag `v0.4.1`, subir los cinco assets de la
   tabla y publicarla (después de borrador solo si los `digest` coinciden).
6. Comprobar después de subir: `sha512`/`size` de `latest.yml` contra el Setup,
   y `digest` de GitHub contra `SHA256SUMS.txt`.

```bash
npm run verify:release
Get-FileHash .\release\Opengravity-Setup-0.4.1.exe -Algorithm SHA256
```

## Avisos para la release

- **Sin firma Authenticode**: Windows mostrará «editor desconocido». Se
  publican las huellas SHA-256 de los dos `.exe` (y sus `digest` de GitHub).
- **El portable no se autoactualiza**: enlazar a la última release.
- **Electron 44.13.4 (Chromium 152)**, Windows 10/11 x64. `engines.node`
  `>=22.12` para construir desde el código.
- **Paridad con Antigravity 2.43.1** (`docs/analysis/antigravity-2.43.md` §9 y
  §10): permisos por ámbito y presets, Teamwork editable, ejecución de
  notebooks, Swarm/Battle Mode tras flag, WSL «Conectar» legible, hosts SSH
  guardados, iconos SVG corregidos. Ver `CHANGELOG.md` (0.4.0 y 0.4.1).
- **La 0.4.0 queda sustituida** por esta 0.4.1; su propio documento es
  `docs/release-0.4.0.md`.

## Pendiente conocido (no bloquea la release)

- SSH contra un host real y WSL en ejecución: sin host ni virtualización en
  esta máquina (el test de WSL queda en skip).
- Sin probar actualización desatendida desde una instalación 0.3.1/0.4.0, macOS
  ni Linux.
- Endurecimiento no bloqueante: hooks PreToolUse ven el código del cuaderno en
  `__codigoCuaderno`; un `allow` de workspace prevalece sobre un `ask` global
  (el `deny` global no se levanta).
