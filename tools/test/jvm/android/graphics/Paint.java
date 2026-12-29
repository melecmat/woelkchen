package android.graphics;
import java.awt.Font;
import java.awt.font.FontRenderContext;
public class Paint {
    public static final int ANTI_ALIAS_FLAG = 1, SUBPIXEL_TEXT_FLAG = 128, FILTER_BITMAP_FLAG = 2;
    public enum Align { LEFT, CENTER, RIGHT }
    public Typeface t; public float size = 12, sr, sx, sy; public int c = 0xFF000000, sc; public Align al = Align.LEFT; public Shader sh; public boolean bold;
    public Paint() { } public Paint(int f) { }
    public void setTypeface(Typeface x) { t = x; } public void setFontVariationSettings(String s) { bold = s.contains("800"); } public void setTextSize(float s) { size = s; } public float getTextSize() { return size; } public void setColor(int x) { c = x; }
    public void setShadowLayer(float r, float x, float y, int k) { sr = r; sx = x; sy = y; sc = k; } public void setTextAlign(Align a) { al = a; } public Align getTextAlign() { return al; } public void setShader(Shader s) { sh = s; }
    public Font font() { return t.f.deriveFont(bold ? Font.BOLD : Font.PLAIN, size); }
    // Java cannot set the weight of a variable font; the bold letters of Nunito are about 5 % wider than the regular ones
    public float measureText(String s) { return (float) t.f.deriveFont(size).getStringBounds(s, new FontRenderContext(null, true, true)).getWidth() * (t.wght ? 1.055f : 1); }
}
