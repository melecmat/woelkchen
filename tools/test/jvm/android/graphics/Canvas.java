package android.graphics;
import java.awt.*;
import java.awt.geom.*;
public class Canvas {
    private final Graphics2D g;
    public Canvas(Bitmap b) { g = b.i.createGraphics(); g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON); g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON); g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC); g.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON); }
    private void ink(Paint p) { if (p.sh != null) g.setPaint(p.sh.p); else g.setColor(new Color(p.c, true)); }
    public void scale(float x, float y) { g.scale(x, y); }
    public void drawRect(float l, float t, float r, float b, Paint p) { ink(p); g.fill(new Rectangle2D.Float(l, t, r - l, b - t)); }
    public void drawRoundRect(RectF r, float a, float b, Paint p) { ink(p); g.fill(new RoundRectangle2D.Float(r.left, r.top, r.right - r.left, r.bottom - r.top, 2 * a, 2 * b)); }
    public void drawBitmap(Bitmap b, Object src, RectF r, Paint p) { g.drawImage(b.i, new AffineTransform((r.right - r.left) / b.getWidth(), 0, 0, (r.bottom - r.top) / b.getHeight(), r.left, r.top), null); }
    public void drawText(String s, float x, float y, Paint p) { float w = p.measureText(s); float l = p.al == Paint.Align.CENTER ? x - w / 2 : p.al == Paint.Align.RIGHT ? x - w : x; g.setFont(p.font()); if (p.sr > 0) { g.setColor(new Color(p.sc, true)); g.drawString(s, l + p.sx, y + p.sy + 0.6f); } ink(p); g.drawString(s, l, y); }
}
