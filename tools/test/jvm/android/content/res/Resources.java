package android.content.res;
public class Resources {
    public static final java.util.List<String> names = new java.util.ArrayList<>();
    public int getIdentifier(String n, String t, String p) { if (!new java.io.File("app/src/main/res/drawable-nodpi/" + n + ".png").exists()) return 0; if (!names.contains(n)) names.add(n); return names.indexOf(n) + 1; }
}
