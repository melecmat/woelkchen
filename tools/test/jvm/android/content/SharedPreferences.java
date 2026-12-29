package android.content;
public class SharedPreferences {
    public final java.util.Map<String, Object> m = new java.util.HashMap<>();
    public String getString(String k, String d) { return m.containsKey(k) ? (String) m.get(k) : d; }
    public long getLong(String k, long d) { return m.containsKey(k) ? (Long) m.get(k) : d; }
}
