# ==============================================================================
# TRAZA — Reglas mínimas R8 / ProGuard para Android Release (clients/android_b)
# ==============================================================================

# Embedding y plugins de Flutter
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.embedding.** { *; }
-keep class io.flutter.plugins.** { *; }
-dontwarn io.flutter.embedding.**

# Actividad principal y bóveda criptográfica nativa (MethodChannel org.trazabilidad/session-vault)
-keep class org.trazabilidad.trazabilidad_android_b.MainActivity { *; }
-keep class org.trazabilidad.trazabilidad_android_b.SessionVault { *; }

# Persistencia SQLite local offline (sqflite)
-keep class com.tekartik.sqflite.** { *; }

# Mantener anotaciones @Keep y líneas para desofuscación con mapping.txt (retrace)
-keepattributes SourceFile,LineNumberTable
-keep @androidx.annotation.Keep class * { *; }
-keepclassmembers class * {
    @androidx.annotation.Keep *;
}
