package android.graphics;
import javax.imageio.ImageIO;
public class BitmapFactory {
    public static class Options { public boolean inScaled, inPremultiplied; }
    private static final java.util.Map<Integer, Bitmap> C = new java.util.HashMap<>();
    public static Bitmap decodeResource(android.content.res.Resources r, int id) { return C.computeIfAbsent(id, k -> { try { return new Bitmap(ImageIO.read(new java.io.File("app/src/main/res/drawable-nodpi/" + android.content.res.Resources.names.get(k - 1) + ".png"))); } catch (Exception e) { throw new RuntimeException(e); } }); }
    public static Bitmap decodeByteArray(byte[] b, int o, int n, Options x) { try { return new Bitmap(ImageIO.read(new java.io.ByteArrayInputStream(b, o, n))); } catch (Exception e) { return null; } }
}
