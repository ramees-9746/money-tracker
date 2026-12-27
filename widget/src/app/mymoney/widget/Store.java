package app.mymoney.widget;

import android.content.Context;
import android.content.SharedPreferences;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.List;

/** Keeps the entries on the phone, inside this app only. */
final class Store {
    private static SharedPreferences file(Context c) { return c.getSharedPreferences("entries", Context.MODE_PRIVATE); }

    private static String random() {
        byte[] b = new byte[8];
        new SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder("w");
        for (byte x : b) s.append(Character.forDigit(x >> 4 & 15, 16)).append(Character.forDigit(x & 15, 16));
        return s.toString();
    }

    static Entries read(Context c) { return Entries.read(file(c).getString("list", "")); }

    // commit, not apply: "Saved" is shown only when it is really on the phone
    private static boolean write(Context c, Entries all) {
        boolean ok = file(c).edit().putString("list", all.write()).commit();
        QuickWidget.refresh(c);
        return ok;
    }

    /** Gives the id, or null when it could not be saved. */
    static synchronized String add(Context c, String type, String category, long amount) {
        Entries all = read(c);
        String id = all.add(random(), type, category, amount, LocalDate.now().toString(), System.currentTimeMillis()).id;
        return write(c, all) ? id : null;
    }

    static synchronized boolean remove(Context c, String id) {
        Entries all = read(c);
        return all.remove(id) && write(c, all);
    }

    static synchronized void markSent(Context c, List<Entries.Entry> sent) {
        Entries all = read(c);
        for (Entries.Entry e : all.list) for (Entries.Entry s : sent) if (e.id.equals(s.id)) e.sent = true;
        write(c, all);
    }

    /** My Money asks once before it accepts entries from a new key, so a strange link cannot add any. */
    static synchronized String key(Context c) {
        String key = file(c).getString("key", null);
        if (key == null) file(c).edit().putString("key", key = random()).commit();
        return key;
    }
}
