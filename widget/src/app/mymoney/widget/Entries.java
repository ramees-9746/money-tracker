package app.mymoney.widget;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

/**
 * The entries typed on the widget, one text line each. No Android code here, so it can be tested on a PC.
 * They are handed to My Money inside the link that opens it. That link gives no answer, so entries of the last
 * weeks are sent every time. My Money knows each one by its id and adds it only once.
 */
final class Entries {
    static final String[] EXPENSE = {"Food", "Groceries", "Travel", "Fuel", "Shopping", "Bills", "Health", "Fun", "Family", "Rent", "Education", "EMI", "Insurance", "Other"};
    static final String[] INCOME = {"Salary", "Business", "Freelance", "Gift", "Interest", "Other income"};
    private static final long DAY = 86400000L;
    static final int SEND_AT_ONCE = 300; // My Money takes at most 500

    static final class Entry {
        String id, type, date, category;
        long amount, created; // amount in 1/1000, as in My Money
        boolean sent;

        String line() { return id + "|" + type + "|" + amount + "|" + date + "|" + created + "|" + category; }
    }

    final List<Entry> list = new ArrayList<>(); // oldest first

    static Entries read(String text) {
        Entries all = new Entries();
        for (String line : text.split("\n")) {
            String[] f = line.split("\\|");
            if (f.length != 7) continue;
            Entry e = new Entry();
            e.id = f[0]; e.type = f[1]; e.amount = Long.parseLong(f[2]); e.date = f[3]; e.created = Long.parseLong(f[4]); e.category = f[5];
            e.sent = f[6].equals("1");
            all.list.add(e);
        }
        return all;
    }

    String write() {
        StringBuilder s = new StringBuilder();
        for (Entry e : list) s.append(e.line()).append(e.sent ? "|1\n" : "|0\n");
        return s.toString();
    }

    Entry add(String id, String type, String category, long amount, String date, long now) {
        Entry e = new Entry();
        e.id = id; e.type = type; e.category = category; e.amount = amount; e.date = date; e.created = now;
        list.add(e);
        list.removeIf(x -> x.sent && x.created < now - 90 * DAY); // never one that was not sent
        return e;
    }

    boolean remove(String id) { return list.removeIf(e -> e.id.equals(id) && !e.sent); }

    int waiting() {
        int n = 0;
        for (Entry e : list) if (!e.sent) n++;
        return n;
    }

    /** What goes in the next link: everything not sent yet, then the newest ones sent in the last 30 days. */
    List<Entry> toSend(long now) {
        List<Entry> out = new ArrayList<>();
        for (Entry e : list) if (!e.sent && out.size() < SEND_AT_ONCE) out.add(e);
        for (int i = list.size() - 1; i >= 0 && out.size() < SEND_AT_ONCE; i--) if (list.get(i).sent && list.get(i).created > now - 30 * DAY) out.add(list.get(i));
        return out;
    }

    /** After the "#", because that part of a link is never sent to a website. */
    static String link(String key, List<Entry> send) {
        if (send.isEmpty()) return "";
        StringBuilder s = new StringBuilder(key);
        for (Entry e : send) s.append('\n').append(e.line());
        return "#in=" + Base64.getUrlEncoder().withoutPadding().encodeToString(s.toString().getBytes(StandardCharsets.UTF_8));
    }

    /** The last different amounts for a category, newest first. */
    List<Long> recentAmounts(String type, String category, int count) {
        LinkedHashSet<Long> found = new LinkedHashSet<>();
        for (int i = list.size() - 1; i >= 0 && found.size() < count; i--) {
            Entry e = list.get(i);
            if (e.type.equals(type) && e.category.equals(category)) found.add(e.amount);
        }
        return new ArrayList<>(found);
    }

    /** Most used first, then the usual order. */
    List<String> categories(String type) {
        List<String> out = new ArrayList<>();
        Collections.addAll(out, type.equals("income") ? INCOME : EXPENSE);
        Map<String, Integer> used = new HashMap<>();
        for (Entry e : list) if (e.type.equals(type)) used.merge(e.category, 1, Integer::sum);
        out.sort((a, b) -> used.getOrDefault(b, 0) - used.getOrDefault(a, 0));
        return out;
    }

    // ---------- the number keys ----------
    static String press(String typed, String key) {
        if (key.equals("⌫")) return typed.isEmpty() ? typed : typed.substring(0, typed.length() - 1);
        String next = key.equals(".") && typed.isEmpty() ? "0." : typed.equals("0") && !key.equals(".") ? key : typed + key;
        return next.matches("\\d{1,9}(\\.\\d{0,2})?") ? next : typed; // no second dot, not too long
    }

    static long value(String typed) {
        if (typed.isEmpty()) return 0;
        String[] p = typed.split("\\.");
        String f = ((p.length > 1 ? p[1] : "") + "000").substring(0, 3);
        return Long.parseLong(p[0]) * 1000 + Long.parseLong(f);
    }

    static String text(long amount) {
        long f = amount % 1000 / 10;
        return amount / 1000 + (f == 0 ? "" : f < 10 ? ".0" + f : "." + f);
    }
}
