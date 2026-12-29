package android.graphics;
import java.awt.Font;
public class Typeface {
    public final Font f; public final boolean wght;
    private Typeface(Font f, boolean w) { this.f = f; wght = w; }
    public static Typeface createFromAsset(android.content.res.AssetManager a, String p) { try { return new Typeface(Font.createFont(Font.TRUETYPE_FONT, new java.io.File("app/src/main/assets/" + p)), p.contains("nunito")); } catch (Exception e) { throw new RuntimeException(e); } }
}
