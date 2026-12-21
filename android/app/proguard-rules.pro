# Methods called from JavaScript must keep their names.
-keepclassmembers class com.memebuttons.app.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
