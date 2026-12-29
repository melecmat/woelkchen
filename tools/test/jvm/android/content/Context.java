package android.content;
import java.io.File;
/** Just enough of Android to try the widget and the mix on a normal computer. Not part of the app. */
public class Context {
    public static final int MODE_PRIVATE = 0;
    public static File cache = new File("/tmp/jt/cache");
    private final java.util.Map<String, SharedPreferences> sp = new java.util.HashMap<>();
    public android.content.res.AssetManager getAssets() { return new android.content.res.AssetManager(); }
    public android.content.res.Resources getResources() { return new android.content.res.Resources(); }
    public File getCacheDir() { cache.mkdirs(); return cache; }
    public String getPackageName() { return "x"; }
    public SharedPreferences getSharedPreferences(String n, int m) { return sp.computeIfAbsent(n, k -> new SharedPreferences()); }
}
