# Sifria release rules. Capacitor/AndroidX ship their own consumer rules;
# these add WebView-bridge keeps.

# androidx.webkit / WebView JS interfaces must survive R8 (used by the Capacitor bridge).
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
-keepattributes SourceFile,LineNumberTable
-dontwarn com.google.android.gms.**
