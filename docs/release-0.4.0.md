# Publicar Opengravity 0.4.0

Estado: **publicada** el 2027-01-01:
<https://github.com/dario90vlc/opengravity/releases/tag/v0.4.0>

Commit y tag: `b456616` (`v0.4.0`), empujados a `origin`; la release tiene los
cinco assets de la tabla y sus `digest` de GitHub coinciden con los SHA-256
locales (`Opengravity-Setup-0.4.0.exe` `3c68949e…`, `Opengravity-0.4.0.exe`
`c7a2932a…`), y `sha512`/`size` de `latest.yml` coinciden con el Setup. La
release `v0.4.1` y su tag se borraron: la 0.4.0 vigente sustituye a la 0.4.0
original (`25aaaba`) y a la 0.4.1 (`f3d50e9`), que se pliegan en este commit.

`0.4.0` es la puesta al día con Antigravity 2.43.1 sobre Electron 44.13.4 /
Chromium 152, con toda la Fase 1–4 aplicada (ver `CHANGELOG.md`, sección 0.4.0).

## Ficheros que se suben a la release

| Fichero | Tamaño | SHA-256 |
|---|---|---|
| `release/Opengravity-Setup-0.4.0.exe` | 126,2 MiB (132 352 268 B) | `3c68949eb728e8bc59f64aed4abfb8915adb5ea118d385c660cdd2d0e9497c30` |
| `release/Opengravity-0.4.0.exe` | 114,5 MiB (120 057 780 B) | `c7a2932a1fbe238805082899b3597a14dd6b7e3378218d9e3fe0aec62c7a0036` |
| `release/Opengravity-Setup-0.4.0.exe.blockmap` | 135,0 KiB (138 203 B) | (diferencial del actualizador) |
| `release/latest.yml` | 351 B | feed de `electron-updater` (`size` 132 352 268, `sha512` `opoo0y4h4KXW/WX3fIkWJ+IYRYHn4azrZqoA+4ffrFRtQc5OiCWUyd5JhQky2zeIsEjc4RPhmztxZHmN+EKkMA==`) |
| `release/SHA256SUMS.txt` | 182 B | huellas de los dos `.exe` |

No se sube el artefacto antiguo de la 0.3.1 que sigue en `release/`.

## Pasos

Hechos:

1. Versión 0.4.0 en `package.json` y `package-lock.json` (la 0.4.1 se pliega en
   esta 0.4.0: icono `edit`, prueba de iconos ampliada, `engines.node >=22.12`),
   `CHANGELOG.md` con una sola entrada `[0.4.0]`, README (en/es) y
   `docs/estado.md` sin referencias a 0.4.1; `docs/release-0.4.1.md` eliminado.
2. `npm run dist` con Electron 44.13.4: genera `Opengravity-Setup-0.4.0.exe`,
   `Opengravity-0.4.0.exe`, su `.blockmap`, `latest.yml` y `release/win-unpacked`.
3. `npm run verify:release`: 14 bien, 2 avisos, 0 problemas; asar 242 ficheros.
   `npm run verify:installer`: entrega (dist contra src, asar, LICENSE, fuentes,
   huellas, `latest.yml`), instalación en silencio en carpeta temporal, arranque
   con CDP, selector «No Project», terminal con hijo real, cierre sin huérfanos y
   desinstalación.
4. Push de `main` (`b456616`) a `origin` y tag anotado `v0.4.0` forzado al
   mismo commit; tag y release `v0.4.1` borrados (local y `origin`).
5. Release de GitHub `v0.4.0` (id `506739744`): assets antiguos borrados,
   subidos los cinco nuevos por `uploads.github.com`, cuerpo reescrito y
   publicada.
6. Comprobado tras subir: `sha512`/`size` de `latest.yml` contra el Setup y los
   `digest` de GitHub contra `SHA256SUMS.txt` y los SHA-256 locales.

## Avisos para la release

- **Sin firma Authenticode**: Windows mostrará «editor desconocido». Es una
  decisión del proyecto; se publican las huellas para que cada cual compruebe lo
  que descarga (y el `.exe` portable también va sin firma).
- **El portable no se autoactualiza**: enlazar a la última release.
- **WSL en ejecución** exige virtualización anidada activada (la lista y el error
  funcionan sin ella); **SSH remoto** necesita un host y claves reales para
  validarse de extremo a extremo.
- **Actualización automática** desde 0.3.1 vía `latest.yml`: no probada de
  extremo a extremo aquí.
- **macOS y Linux** sin probar.
