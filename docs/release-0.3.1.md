# Publicar Opengravity 0.3.1

Estado: **publicada** el 2026-11-30:
<https://github.com/dario90vlc/opengravity/releases/tag/v0.3.1>

Commit `eeee262` (tag `v0.3.1`), `npm test` en 620/620 y
`npm run verify:release` en «entregable, con lo avisado». Los commits y el tag
están pusheados, y la release tiene los cinco assets con los SHA-256 de abajo
(comprobados contra los `digest` de GitHub).

## Ficheros que se suben a la release

| Fichero | Tamaño | SHA-256 |
|---|---|---|
| `release/Opengravity-Setup-0.3.1.exe` | 94,36 MB (98 942 535 B) | `54d899ed383c33111e587a267417a18bbff11289e268f18b3bdd162bd0c28ce5` |
| `release/Opengravity-0.3.1.exe` | 86,35 MB | `1e434e3a5ecc2841226e4f718627b77ac51d37c00b7224a454cdfe24d542b1d9` |
| `release/Opengravity-Setup-0.3.1.exe.blockmap` | 0,1 MB | (diferencial del actualizador) |
| `release/latest.yml` | — | feed de `electron-updater` |
| `release/SHA256SUMS.txt` | — | huellas de los dos `.exe` |

No se suben los artefactos antiguos de 0.2.0/0.3.0 que siguen en `release/`.

## Pasos (hechos)

1. **Push de los commits y del tag**: `main` en `eeee262`, tag `v0.3.1`
   empujado a `origin`.
2. **Release de GitHub** creada como borrador, assets subidos y publicada.
   `latest.yml` viaja en la release: es lo que consulta la app para actualizarse.
3. Comprobado después de subir: el `sha512`/`size` de `latest.yml` coinciden con
   el Setup, y los `digest` de GitHub coinciden con `SHA256SUMS.txt`.
4. Verificación local:

   ```bash
   npm run verify:release
   Get-FileHash .\release\Opengravity-Setup-0.3.1.exe -Algorithm SHA256
   ```

## Avisos que conviene copiar en la release

- **Sin firma Authenticode**: Windows mostrará «editor desconocido». Es una
  decisión del proyecto; se publican las huellas para que cada cual compruebe
  lo que descarga.
- **El portable no se autoactualiza**: enlace a la última release en su lugar.
- **La 0.3.0 no guardaba sesiones**: la 0.3.1 lo corrige y usa un número nuevo
  para que el actualizador la ofrezca.
- **Paridad de shell con Antigravity 2.36**: menús de ventana, pastillas de
  contexto, Plugins y worktree; las diferencias de métricas de fuente están
  anotadas en `docs/analysis/antigravity-2.36.md`.

## Pendiente conocido (no bloquea la release)

- Presets `Turbo Default`/`Auto` con semántica propia, menú de modelo y
  sustitución voz/envío del composer.
- Worktree de usuario no ejecutado de extremo a extremo.
- Deuda mayor: JSON Schema de argumentos, `senderFrame`, troceo de `main.cjs`,
  pruebas de UI, CI Linux y benchmark.
