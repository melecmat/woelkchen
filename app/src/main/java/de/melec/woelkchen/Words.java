package de.melec.woelkchen;

import java.util.Locale;

/** The language of widget and alerts. English is the fallback for every phone that speaks neither German nor Czech (or Slovak). */
final class Words {
    final String code;

    Words(String l) {
        code = "de".equals(l) ? "de" : "cs".equals(l) || "sk".equals(l) ? "cs" : "en";
    }

    String t(String en, String de, String cs) {
        return "de".equals(code) ? de : "cs".equals(code) ? cs : en;
    }

    Locale locale() {
        return "de".equals(code) ? Locale.GERMANY : "cs".equals(code) ? new Locale("cs", "CZ") : Locale.UK;
    }
}
