# Generar y compartir el archivo `.apk` de Vértice Vivo

El proyecto ya quedó corregido y sincronizado con **PWA completa** y **Capacitor Android** (`co.verticevivo.lacruz`, `versionCode 2`, `versionName 1.1`), firma habilitada (`V1 + V2 + V3`), compatibilidad para Android 6.0+ y los nuevos íconos transparentes.

## ¿Por qué antes decía «No se instaló la app» en otros celulares?

Las causas más comunes eran:
1. **APK sin firmar (`app-release-unsigned.apk`)**: si compilabas *Release* sin firma, Android rechaza la instalación en todos los celulares. Ahora `android/app/build.gradle` siempre firma el APK con **V1, V2 y V3** (usa `android/keystore.properties` si lo creas, o firma de prueba automáticamente para que sí instale).
2. **Conflicto con una versión anterior**: si el celular ya tenía instalada una versión vieja firmada con otra llave distinta, Android muestra *"No se instaló la app"*. Hay que desinstalar la versión anterior primero.
3. **Bloqueo de seguridad de Android / Play Protect**: Android bloquea por defecto los archivos `.apk` enviados por WhatsApp, Chrome o Archivos hasta permitir **"Instalar apps desconocidas"** y, si sale Play Protect, tocar **"Más detalles → Instalar de todos modos"**.
4. **Archivo dañado o enlace incorrecto**: al enviar el `.apk` directo por chat a veces se corta o no descarga completo. Es mejor compartirlo por Google Drive o enlace directo HTTPS.
5. **Recursos desactualizados**: `android/` tenía archivos web e íconos antiguos; ya quedaron actualizados.

---

## Opción 1: Más rápida y recomendada (PWABuilder)
1. Publica la app con el botón **Publicar** (usa el enlace público HTTPS, **no** el enlace privado de desarrollo).
2. Entra a https://www.pwabuilder.com/ y pega ese enlace HTTPS público.
3. En **Android**, pulsa **Package for Stores → Generate → Download**.
4. Obtendrás un archivo `.apk` **firmado y listo** para instalar y compartir.

## Opción 2: Con Android Studio (proyecto nativo en `android/`)
1. Sincroniza el proyecto a GitHub o descárgalo en tu computador.
2. Instala Node.js y Android Studio.
3. En la carpeta del proyecto ejecuta:
   ```bash
   npm install
   npm run android:sync
   npm run android:open
   ```
4. Para generar un APK que funcione en cualquier celular y puedas actualizar siempre:
   - En Android Studio ve a **Build → Generate Signed App Bundle / APK… → APK**.
   - Crea o selecciona **siempre la misma llave (`.jks`)** y guarda tu contraseña en un lugar seguro.
   - Marca **V1 (Jar Signature)** y **V2 (Full APK Signature)**.
   - El archivo final saldrá en `android/app/release/app-release.apk`.

### Firma automática por `keystore.properties` (opcional)
Si quieres firmar desde consola con tu llave permanente, crea `android/keystore.properties` (no lo subas a GitHub):
```properties
storeFile=/ruta/a/tu-llave.jks
storePassword=TU_CLAVE
keyAlias=tu_alias
keyPassword=TU_CLAVE
```

---

## Qué decirles a las personas si su celular no deja instalar el `.apk`
1. **Si ya tenían una versión vieja**: desinstálala primero antes de abrir la nueva.
2. **Permiso de instalación**: cuando Android diga *«Por seguridad, tu teléfono no puede instalar apps desconocidas»*, toca **Ajustes → Permitir desde esta fuente**.
3. **Google Play Protect**: si sale aviso, toca **Más detalles → Instalar de todos modos**.
4. **Espacio y descarga completa**: verifica que el `.apk` haya descargado al 100% y que el celular tenga al menos 200 MB libres.
5. **Alternativa sin bloqueos**: envíales el enlace web público para que la instalen directo desde Chrome (**⋮ → Instalar aplicación**) o Safari en iPhone (**Compartir → Agregar a pantalla de inicio**).
