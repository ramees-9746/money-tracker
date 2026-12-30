package app.mymoney.widget;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Copies of the data in Download/My Money, where they stay even when the app is removed. They need no permission.
 * One file for each day of the week and one for each month, so a mistake cannot spoil every copy.
 */
final class Copies {
    private static final ScheduledExecutorService WORKER = Executors.newSingleThreadScheduledExecutor();
    private static ScheduledFuture<?> next;

    static synchronized void soon(Context c, int seconds) {
        Context app = c.getApplicationContext();
        if (next != null) next.cancel(false);
        next = WORKER.schedule(() -> write(app), seconds, TimeUnit.SECONDS);
    }

    static void later(Runnable job) { WORKER.execute(job); }

    static String[] names(LocalDate d) {
        return new String[] {
            "my-money-auto-" + d.getDayOfWeek().getValue() + "-" + d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH) + ".txt",
            "my-money-auto-" + d.toString().substring(0, 7) + ".txt"};
    }

    static void write(Context c) {
        SharedPreferences s = Store.settings(c);
        if (!s.getBoolean("copies", true)) return;
        try {
            String text = Store.load(c);
            if (text.isEmpty() || new JSONObject(text).getJSONArray("entries").length() == 0) return; // never an empty list over a good copy
            for (String name : names(LocalDate.now())) put(c, s, name, text.getBytes(StandardCharsets.UTF_8));
            s.edit().putLong("lastCopy", System.currentTimeMillis()).remove("copyFailed").apply();
        } catch (IOException | JSONException | RuntimeException e) { // a phone maker's storage may throw anything
            s.edit().putBoolean("copyFailed", true).apply();
        }
    }

    private static void put(Context c, SharedPreferences s, String name, byte[] b) throws IOException {
        ContentResolver r = c.getContentResolver();
        String known = s.getString("copy:" + name, null);
        Uri file = known == null ? null : Uri.parse(known);
        if (file != null) try (Cursor q = r.query(file, new String[] {MediaStore.MediaColumns._ID}, null, null, null)) { // deleted by me since?
            if (q == null || !q.moveToFirst()) file = null;
        }
        if (file == null) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "text/plain");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/My Money");
            file = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (file == null) throw new IOException("no file");
            s.edit().putString("copy:" + name, file.toString()).commit();
        }
        try (OutputStream out = r.openOutputStream(file, "wt")) {
            if (out == null) throw new IOException("no file");
            out.write(b);
        }
        try (ParcelFileDescriptor f = r.openFileDescriptor(file, "r")) {
            if (f == null || f.getStatSize() != b.length) throw new IOException("not complete");
        }
    }
}
