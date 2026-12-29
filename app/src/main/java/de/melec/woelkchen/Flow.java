package de.melec.woelkchen;

/** Follows rain areas through the last radar pictures and says when they reach a point. Same method as assets/app/js/flow.js.
 *  Pictures hold sqrt(mm per hour), row 0 is north, the last one is "now". */
final class Flow {
    private static final class Pic {
        final float[] f;
        final int w, h;
        double dt; // hours before "now"

        Pic(float[] f, int w, int h) {
            this.f = f;
            this.w = w;
            this.h = h;
        }
    }

    static final class Move {
        double u, v, q; // km/h to the east and south, how well the pictures match
    }

    private final Pic now;
    private final Pic[] coarse, mid;
    private final double km, ka, kb;

    /** @param t times in ms, oldest first */
    Flow(float[][] pics, long[] t, int w, int h, double km) {
        this.km = km;
        int a = Math.max(1, (int) Math.round(12 / km)), b = Math.max(1, (int) Math.round(4.6 / km)), n = pics.length, from = Math.max(0, n - 4);
        ka = a * km;
        kb = b * km;
        now = new Pic(pics[n - 1], w, h);
        coarse = new Pic[n - from];
        mid = new Pic[n - from];
        for (int i = from; i < n; i++) {
            coarse[i - from] = pool(pics[i], w, h, a);
            mid[i - from] = pool(pics[i], w, h, b);
            coarse[i - from].dt = mid[i - from].dt = (t[n - 1] - t[i]) / 3.6e6;
        }
    }

    private static Pic pool(float[] f, int w, int h, int k) {
        int W = w / k, H = h / k;
        float[] o = new float[W * H];
        for (int y = 0; y < H; y++)
            for (int x = 0; x < W; x++) {
                double s = 0;
                for (int j = 0; j < k; j++) for (int i = 0, r = (y * k + j) * w + x * k; i < k; i++) s += f[r + i];
                o[y * W + x] = (float) (s / (k * k));
            }
        return new Pic(o, W, H);
    }

    private static double bil(Pic g, double x, double y) {
        int x0 = (int) Math.floor(x), y0 = (int) Math.floor(y);
        if (x0 < 0 || y0 < 0 || x0 >= g.w - 1 || y0 >= g.h - 1) return 0;
        int i = y0 * g.w + x0;
        double fx = x - x0, fy = y - y0;
        return (g.f[i] * (1 - fx) + g.f[i + 1] * fx) * (1 - fy) + (g.f[i + g.w] * (1 - fx) + g.f[i + g.w + 1] * fx) * fy;
    }

    private static double score(Pic[] lv, double px, double X, double Y, double sig, double u, double v, int stride) {
        Pic n = lv[lv.length - 1];
        int r = (int) Math.ceil(2 * sig / px), cx = (int) Math.round(X / px), cy = (int) Math.round(Y / px);
        int x0 = Math.max(0, cx - r), x1 = Math.min(n.w - 1, cx + r), y0 = Math.max(0, cy - r), y1 = Math.min(n.h - 1, cy + r);
        double S = 0;
        int N = 0;
        double[] wx = new double[Math.max(0, x1 - x0 + 1)];
        for (int i = 0; i < wx.length; i++) {
            double e = ((x0 + i) * px - X) / sig;
            wx[i] = Math.exp(-0.5 * e * e);
        }
        for (int k = 0; k < lv.length - 1; k++) {
            Pic p = lv[k];
            double dx = u * p.dt / px, dy = v * p.dt / px;
            int ix = (int) Math.floor(-dx), iy = (int) Math.floor(-dy);
            double fx = -dx - ix, fy = -dy - iy, c00 = (1 - fx) * (1 - fy), c10 = fx * (1 - fy), c01 = (1 - fx) * fy, c11 = fx * fy, ab = 0, aa = 0, bb = 0;
            for (int y = y0; y <= y1; y += stride) {
                double ey = (y * px - Y) / sig, wy = Math.exp(-0.5 * ey * ey);
                int q = y + iy;
                boolean inY = q >= 0 && q < p.h - 1;
                for (int x = x0; x <= x1; x += stride) {
                    double b = n.f[y * n.w + x], a = 0;
                    int g = x + ix;
                    if (inY && g >= 0 && g < p.w - 1) {
                        int i = q * p.w + g;
                        a = p.f[i] * c00 + p.f[i + 1] * c10 + p.f[i + p.w] * c01 + p.f[i + p.w + 1] * c11;
                    }
                    if (a == 0 && b == 0) continue;
                    double m = wy * wx[x - x0];
                    ab += m * a * b;
                    aa += m * a * a;
                    bb += m * b * b;
                }
            }
            if (aa > 1e-6 && bb > 1e-6) {
                S += ab / Math.sqrt(aa * bb);
                N++;
            }
        }
        return N == 0 ? 0 : S / N;
    }

    private static double energy(Pic g, double px, double X, double Y, double sig) {
        int r = (int) Math.ceil(2 * sig / px), cx = (int) Math.round(X / px), cy = (int) Math.round(Y / px);
        double s = 0;
        for (int y = Math.max(0, cy - r); y <= Math.min(g.h - 1, cy + r); y += 2)
            for (int x = Math.max(0, cx - r); x <= Math.min(g.w - 1, cx + r); x += 2) {
                double ex = (x * px - X) / sig, ey = (y * px - Y) / sig;
                s += Math.exp(-0.5 * (ex * ex + ey * ey)) * g.f[y * g.w + x];
            }
        return s * 4 * px * px;
    }

    Move speed(double X, double Y, double sig) {
        Move o = new Move();
        if (energy(mid[mid.length - 1], kb, X, Y, sig) < 60) return o;
        double best = -1;
        for (int u = -125; u <= 125; u += 25)
            for (int v = -125; v <= 125; v += 25) {
                double s = score(coarse, ka, X, Y, sig, u, v, 1) - (u * u + v * v) * 1.2e-6;
                if (s > best) {
                    best = s;
                    o.u = u;
                    o.v = v;
                }
            }
        for (int st : new int[]{10, 4}) {
            double u0 = o.u, v0 = o.v;
            best = -1;
            for (double i = -1.5; i <= 1.5; i += 0.75)
                for (double j = -1.5; j <= 1.5; j += 0.75) {
                    double s = score(mid, kb, X, Y, sig, u0 + i * st, v0 + j * st, 2);
                    if (s > best) {
                        best = s;
                        o.u = u0 + i * st;
                        o.v = v0 + j * st;
                    }
                }
        }
        o.q = best;
        return o;
    }

    /** mm per hour at X, Y (km from the top left corner), every {@code step} minutes after the last picture. */
    double[] point(double X, double Y, int minutes, int step) {
        Move s = speed(X, Y, 130);
        if (s.q > 0.2) {
            Move t = speed(X - s.u * 0.8, Y - s.v * 0.8, 130);
            if (t.q > s.q - 0.1) s = t;
        }
        double[] o = new double[minutes / step + 1];
        for (int k = 0; k < o.length; k++) {
            int m = k * step;
            double x = (X - s.u * m / 60) / km, y = (Y - s.v * m / 60) / km, r = (1.2 + m * 0.035) / km, a = 0, n = 0;
            for (int j = -2; j <= 2; j++)
                for (int i = -2; i <= 2; i++) {
                    double w = Math.exp(-0.25 * (i * i + j * j)), v = bil(now, x + i * r / 2, y + j * r / 2);
                    a += w * v * v;
                    n += w;
                }
            o[k] = a / n;
        }
        return o;
    }
}
