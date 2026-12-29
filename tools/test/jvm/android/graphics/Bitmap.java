package android.graphics;
import java.awt.image.BufferedImage;
public class Bitmap {
    public enum Config { ARGB_8888 }
    public BufferedImage i;
    public Bitmap(BufferedImage i) { this.i = i; }
    public static Bitmap createBitmap(int w, int h, Config c) { return new Bitmap(new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB)); }
    public int getWidth() { return i.getWidth(); }
    public int getHeight() { return i.getHeight(); }
    public void getPixels(int[] p, int o, int s, int x, int y, int w, int h) { i.getRGB(x, y, w, h, p, o, s); }
    public void recycle() { }
}
