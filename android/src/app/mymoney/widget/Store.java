package app.mymoney.widget;

import android.content.Context;
import android.content.SharedPreferences;
import android.icu.text.NumberFormat;
import android.icu.util.Currency;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Everything kept on the phone, inside this app only: the money data, the entries from the widget, the settings. */
final class Store {
    // ---------- the money data, written and read by the My Money screen ----------
    private static AtomicFile data(Context c) { return new AtomicFile(new File(c.getFilesDir(), "my-money.json")); }

    static synchronized String load(Context c) {
        AtomicFile f = data(c);
        try { return new String(f.readFully(), StandardCharsets.UTF_8); } catch (IOException e) {
            if (!f.getBaseFile().exists()) return ""; // a new app
            throw new IllegalStateException("The data could not be read", e); // must not look like a new app
        }
    }

    /** The old file stays until the new one is complete. */
    static synchronized boolean save(Context c, String text) {
        if (!text.startsWith("{")) return false;
        AtomicFile f = data(c);
        byte[] b = text.getBytes(StandardCharsets.UTF_8);
        FileOutputStream out = null;
        try {
            out = f.startWrite();
            out.write(b);
            f.finishWrite(out);
            QuickWidget.refreshSoon(c);
            return f.getBaseFile().length() == b.length;
        } catch (IOException e) {
            if (out != null) f.failWrite(out);
            return false;
        }
    }

    static List<String> ownCategories(Context c, String type) {
        try {
            JSONArray a = new JSONObject(load(c)).getJSONObject("cats").getJSONArray(type);
            List<String> out = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) out.add(a.getString(i));
            return out;
        } catch (JSONException | IllegalStateException e) { return Collections.emptyList(); }
    }

    /** What I spent today, also from entries the My Money screen has not taken yet. Ready to show, like ₹1,250. */
    static String spentToday(Context c) {
        long sum = 0;
        String today = LocalDate.now().toString(), currency = "INR";
        Set<String> known = new HashSet<>();
        try {
            String text = load(c);
            if (!text.isEmpty()) {
                JSONObject data = new JSONObject(text);
                currency = data.optString("currency", "INR");
                JSONArray list = data.getJSONArray("entries");
                for (int i = 0; i < list.length(); i++) {
                    JSONObject e = list.getJSONObject(i);
                    if (!today.equals(e.optString("date"))) continue;
                    known.add(e.optString("id"));
                    if ("expense".equals(e.optString("type"))) sum += e.getLong("amount");
                }
            }
        } catch (JSONException | IllegalStateException e) { return null; }
        for (Entries.Entry e : read(c).list) if (!e.sent && e.type.equals("expense") && e.date.equals(today) && !known.contains(e.id)) sum += e.amount;
        NumberFormat f = NumberFormat.getCurrencyInstance(currency.equals("INR") ? new Locale("en", "IN") : Locale.ENGLISH);
        try { f.setCurrency(Currency.getInstance(currency)); } catch (IllegalArgumentException e) { return null; }
        f.setMinimumFractionDigits(0);
        f.setMaximumFractionDigits(0);
        return f.format(Math.round(sum / 1000.0));
    }

    // ---------- settings: only for this phone, not in any backup ----------
    static SharedPreferences settings(Context c) { return c.getSharedPreferences("phone", Context.MODE_PRIVATE); }

    // ---------- entries from the widget ----------
    private static SharedPreferences file(Context c) { return c.getSharedPreferences("entries", Context.MODE_PRIVATE); }

    private static String random() {
        byte[] b = new byte[8];
        new SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder("w");
        for (byte x : b) s.append(Character.forDigit(x >> 4 & 15, 16)).append(Character.forDigit(x & 15, 16));
        return s.toString();
    }

    static synchronized Entries read(Context c) { return Entries.read(file(c).getString("list", "")); }

    // commit, not apply: "Saved" is shown only when it is really on the phone
    private static boolean write(Context c, Entries all) {
        boolean ok = file(c).edit().putString("list", all.write()).commit();
        QuickWidget.refreshSoon(c);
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

    static synchronized void taken(Context c, String ids) {
        Entries all = read(c);
        all.taken(Arrays.asList(ids.split("\n")));
        write(c, all);
    }
}
