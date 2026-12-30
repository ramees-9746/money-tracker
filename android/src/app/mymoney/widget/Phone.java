package app.mymoney.widget;

import android.content.SharedPreferences;
import android.webkit.JavascriptInterface;
import org.json.JSONException;
import org.json.JSONObject;

/** What the My Money page can ask the phone to do. In the page it is called "Phone". Only the page inside this app can use it. */
final class Phone {
    private final MainActivity a;

    Phone(MainActivity a) { this.a = a; }

    @JavascriptInterface public String load() { return Store.load(a); }

    @JavascriptInterface public boolean save(String text) {
        boolean ok = Store.save(a, text);
        if (ok) Copies.soon(a, 3);
        return ok;
    }

    @JavascriptInterface public String waiting() { return Store.read(a).waitingLines(); }

    @JavascriptInterface public void taken(String ids) { Store.taken(a, ids); }

    @JavascriptInterface public String info() throws JSONException {
        SharedPreferences s = Store.settings(a);
        return new JSONObject().put("version", a.version()).put("lock", s.getBoolean("lock", false)).put("remind", s.getString("remind", ""))
            .put("today", s.getBoolean("today", true)).put("copies", s.getBoolean("copies", true)).put("lastCopy", s.getLong("lastCopy", 0)).put("copyFailed", s.getBoolean("copyFailed", false)).toString();
    }

    @JavascriptInterface public void setCopies(boolean on) {
        Store.settings(a).edit().putBoolean("copies", on).remove("copyFailed").commit();
        if (on) Copies.soon(a, 0);
    }

    @JavascriptInterface public void setToday(boolean on) {
        Store.settings(a).edit().putBoolean("today", on).commit();
        QuickWidget.refreshSoon(a);
    }

    // These answer later with phoneApp.done(result).
    @JavascriptInterface public void setLock(boolean on) { a.runOnUiThread(() -> a.setLock(on)); }
    @JavascriptInterface public void setReminder(String time) { a.runOnUiThread(() -> a.setReminder(time)); }
    @JavascriptInterface public void saveFile(String name, String type, String text) { a.runOnUiThread(() -> a.saveFile(name, type, text)); }
    @JavascriptInterface public void pickContact() { a.runOnUiThread(a::pickContact); }

    @JavascriptInterface public String shared() { return a.takeShared(); }
    @JavascriptInterface public void shareText(String text) { a.runOnUiThread(() -> a.shareText(text)); }
    @JavascriptInterface public void print() { a.runOnUiThread(a::printPage); }
    @JavascriptInterface public void addWidget() { a.runOnUiThread(a::addWidget); }
    @JavascriptInterface public void newVersion() { a.runOnUiThread(a::newVersion); }
}
