# Generar el archivo `.apk` de Vértice Vivo

El proyecto ya quedó listo con **PWA completa** y **Capacitor Android** (`co.verticevivo.lacruz`).

## Opción 1: Más rápida (sin instalar programas — PWABuilder)
1. Publica la app con el botón **Publicar**.
2. Entra a https://www.pwabuilder.com/ y pega el enlace HTTPS publicado.
3. En **Android**, pulsa **Package for Stores → Generate → Download** y obtendrás tu archivo `.apk` listo para compartir e instalar.

## Opción 2: Con Android Studio (proyecto nativo incluido en `android/`)
1. Sincroniza el proyecto a GitHub o descárgalo en tu computador.
2. Instala Node.js y Android Studio.
3. Ejecuta en la carpeta del proyecto:
   ```bash
   npm install
   npm run android:sync
   npm run android:open
   ```
4. En Android Studio ve a **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. El archivo `.apk` se guardará en `android/app/build/outputs/apk/debug/app-debug.apk`.
