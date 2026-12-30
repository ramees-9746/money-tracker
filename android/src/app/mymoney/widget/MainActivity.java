package app.mymoney.widget;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.KeyguardManager;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.hardware.biometrics.BiometricManager.Authenticators;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.print.PrintManager;
import android.provider.ContactsContract.CommonDataKinds;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Collections;
import org.json.JSONException;
import org.json.JSONObject;

/** The My Money screen. The page and its files are inside the app, so it works without internet and asks for none. */
public class MainActivity extends Activity {
    // Google keeps this address free for pages inside apps. Nothing is ever loaded from the internet.
    static final String HOST = "appassets.androidplatform.net", PAGE = "https://" + HOST + "/";
    private static final String SITE = "https://ramees-9746.github.io/money-tracker/android/";
    private static final int CHOOSE_FILE = 1, SAVE_FILE = 2, CONTACT = 3, NOTIFY = 4;
    private static final int LOCK_AFTER = 30_000, MAX_FILE = 30_000_000;

    private WebView web;
    private View cover;
    private ValueCallback<Uri[]> fileReply;
    private String shared, remindTime;
    private boolean locked, asking;
    private long leftAt;

    static Intent intent(Context c, String query) {
        return new Intent(c, MainActivity.class).setData(Uri.parse("mymoney:" + query));
    }

    // ---------- the page ----------
    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.page));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true); // only in out/debug.apk
        web.addJavascriptInterface(new Phone(this), "Phone");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chooser());
        root.addView(web);
        cover = cover();
        root.addView(cover);
        setContentView(root);

        locked = Store.settings(this).getBoolean("lock", false);
        showLock();
        readShared(getIntent());
        // After a restart by Android itself the old link must not open its form again.
        web.loadUrl(PAGE + (state == null ? query(getIntent()) : ""));
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        readShared(i);
        String q = query(i);
        if (!q.isEmpty()) js("phoneApp.open(" + JSONObject.quote(q) + ")");
    }

    private static String query(Intent i) {
        Uri link = i.getData();
        return link != null && "mymoney".equals(link.getScheme()) && link.getSchemeSpecificPart().startsWith("?") ? link.toString().substring(8) : "";
    }

    void js(String call) { if (web != null) web.evaluateJavascript("window.phoneApp && " + call, null); }

    private void done(Object result) { js("phoneApp.done(" + (result instanceof String ? JSONObject.quote((String) result) : String.valueOf(result)) + ")"); }

    @Override public void onBackPressed() {
        if (locked) { moveTaskToBack(true); return; }
        web.evaluateJavascript("!!window.phoneApp && phoneApp.back()", used -> { if (!"true".equals(used)) moveTaskToBack(true); });
    }

    @Override protected void onStart() {
        super.onStart();
        if (leftAt != 0 && SystemClock.elapsedRealtime() - leftAt > LOCK_AFTER && Store.settings(this).getBoolean("lock", false)) locked = true;
        showLock();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        if (locked && !asking) askUnlock();
        else if (!locked) web.requestFocus();
        js("phoneApp.wake()"); // takes the entries from the widget
    }

    @Override protected void onPause() { web.onPause(); super.onPause(); }

    @Override protected void onStop() {
        super.onStop();
        leftAt = SystemClock.elapsedRealtime();
        Copies.soon(this, 0);
    }

    @Override protected void onDestroy() {
        web.destroy();
        web = null;
        super.onDestroy();
    }

    private final class Pages extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && "https".equals(u.getScheme())) {
                String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
                try {
                    return new WebResourceResponse(type(path), path.endsWith(".png") ? null : "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), getAssets().open(path.substring(1)));
                } catch (IOException e) { /* not one of our files */ }
            } else if (!"http".equals(u.getScheme()) && !"https".equals(u.getScheme())) return null; // data: pictures, chosen files
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) return false;
            if ("tel".equals(u.getScheme())) open(new Intent(Intent.ACTION_DIAL, u));
            else if ("https".equals(u.getScheme())) open(new Intent(Intent.ACTION_VIEW, u));
            return true;
        }

        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // Android stopped the page to get memory
            recreate();
            return true;
        }
    }

    static String type(String path) {
        return path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".png") ? "image/png" : "application/json";
    }

    private boolean open(Intent i) {
        try { startActivity(i); return true; } catch (ActivityNotFoundException | SecurityException e) {
            Toast.makeText(this, "No app can open this.", Toast.LENGTH_LONG).show();
            return false;
        }
    }

    // ---------- files ----------
    private final class Chooser extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> reply, FileChooserParams p) {
            if (fileReply != null) fileReply.onReceiveValue(null);
            fileReply = reply;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"); // some file apps give .txt another type
            try { startActivityForResult(i, CHOOSE_FILE); return true; } catch (ActivityNotFoundException e) { fileReply = null; return false; }
        }
    }

    private File outbox() { return new File(getCacheDir(), "file-to-save"); }

    /** Asks where to save: Google Drive, Downloads and others. */
    void saveFile(String name, String type, String text) {
        try {
            Files.write(outbox().toPath(), text.getBytes(StandardCharsets.UTF_8)); // Android may restart this screen while I choose
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE_FILE);
        } catch (IOException | ActivityNotFoundException e) { done(false); }
    }

    private void writeTo(Uri to) {
        new Thread(() -> { // Drive can be slow
            boolean ok = false;
            try (OutputStream out = getContentResolver().openOutputStream(to)) {
                if (out != null) { Files.copy(outbox().toPath(), out); ok = true; }
            } catch (IOException | RuntimeException e) { /* told below */ }
            boolean saved = ok;
            outbox().delete();
            runOnUiThread(() -> {
                if (!saved) Toast.makeText(this, "The file could not be saved.", Toast.LENGTH_LONG).show();
                done(saved);
            });
        }).start();
    }

    /** A backup file sent from another app. The page asks before it uses it. */
    private void readShared(Intent i) {
        if (!Intent.ACTION_SEND.equals(i.getAction())) return;
        Uri file = i.getParcelableExtra(Intent.EXTRA_STREAM);
        i.setAction(Intent.ACTION_MAIN); // only once
        if (file == null || !"content".equals(file.getScheme())) { tell("Share a My Money backup file."); return; }
        try (InputStream in = getContentResolver().openInputStream(file)) {
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] part = new byte[65536];
            for (int n; in != null && (n = in.read(part)) > 0 && all.size() < MAX_FILE; ) all.write(part, 0, n);
            shared = new String(all.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException | RuntimeException e) { tell("The file could not be read."); }
    }

    synchronized String takeShared() {
        String text = shared == null ? "" : shared;
        shared = null;
        return text;
    }

    private void tell(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

    void pickContact() {
        try { startActivityForResult(new Intent(Intent.ACTION_PICK, CommonDataKinds.Phone.CONTENT_URI), CONTACT); } catch (ActivityNotFoundException e) { done(null); }
    }

    @Override protected void onActivityResult(int what, int result, Intent i) {
        super.onActivityResult(what, result, i);
        Uri u = result == RESULT_OK && i != null ? i.getData() : null;
        if (what == CHOOSE_FILE && fileReply != null) {
            fileReply.onReceiveValue(u == null ? null : new Uri[] {u});
            fileReply = null;
        } else if (what == SAVE_FILE) {
            if (u == null) done(false); else writeTo(u);
        } else if (what == CONTACT) done(u == null ? null : contact(u));
    }

    private JSONObject contact(Uri u) { // the chosen one only, so no permission for all contacts is needed
        try (Cursor q = getContentResolver().query(u, new String[] {CommonDataKinds.Phone.DISPLAY_NAME, CommonDataKinds.Phone.NUMBER}, null, null, null)) {
            if (q != null && q.moveToFirst()) return new JSONObject().put("name", q.getString(0)).put("tel", q.getString(1));
        } catch (JSONException | RuntimeException e) { /* told by the page */ }
        return null;
    }

    // ---------- small jobs for the page ----------
    void shareText(String text) { open(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)); }

    void printPage() { getSystemService(PrintManager.class).print("My Money report", web.createPrintDocumentAdapter("My Money report"), null); }

    void newVersion() { open(new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + "?have=" + version()))); }

    void addWidget() {
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        if (!m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new ComponentName(this, QuickWidget.class), null, null))
            tell("Hold an empty place on the home screen, tap Widgets, and find My Money.");
    }

    int version() {
        try { return (int) getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode(); } catch (PackageManager.NameNotFoundException e) { return 0; }
    }

    // ---------- daily reminder ----------
    void setReminder(String time) {
        if (!time.isEmpty() && !time.matches("([01]\\d|2[0-3]):[0-5]\\d")) { done(false); return; }
        if (!time.isEmpty() && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            remindTime = time;
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
            return;
        }
        Store.settings(this).edit().putString("remind", time).commit();
        Reminder.schedule(this);
        done(true);
    }

    @Override public void onRequestPermissionsResult(int what, String[] names, int[] got) {
        super.onRequestPermissionsResult(what, names, got);
        if (what != NOTIFY || remindTime == null) return;
        String time = remindTime;
        remindTime = null;
        if (got.length > 0 && got[0] == PackageManager.PERMISSION_GRANTED) setReminder(time); else done(false);
    }

    // ---------- app lock ----------
    private boolean canLock() { return getSystemService(KeyguardManager.class).isDeviceSecure(); }

    void setLock(boolean on) {
        if (!on) { Store.settings(this).edit().putBoolean("lock", false).commit(); showLock(); done(true); return; }
        if (!canLock()) { tell("First set a screen lock in the phone's settings."); done(false); return; }
        prompt(ok -> { if (ok) Store.settings(this).edit().putBoolean("lock", true).commit(); showLock(); done(ok); });
    }

    private void askUnlock() {
        if (!canLock()) { locked = false; showLock(); return; } // I removed the phone's own lock
        prompt(ok -> { if (ok) { locked = false; showLock(); web.requestFocus(); } });
    }

    private interface Answer { void is(boolean ok); }

    private void prompt(Answer a) {
        asking = true;
        new BiometricPrompt.Builder(this).setTitle("My Money").setAllowedAuthenticators(Authenticators.BIOMETRIC_WEAK | Authenticators.DEVICE_CREDENTIAL).build()
            .authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { asking = false; a.is(true); }
                @Override public void onAuthenticationError(int code, CharSequence text) { asking = false; a.is(false); }
            });
    }

    private void showLock() {
        cover.setVisibility(locked ? View.VISIBLE : View.GONE);
        web.setVisibility(locked ? View.INVISIBLE : View.VISIBLE);
        // Hides the money in the list of open apps too.
        if (Store.settings(this).getBoolean("lock", false)) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private View cover() {
        Look look = new Look(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(getColor(R.color.page));
        box.setClickable(true);
        TextView title = look.text("My Money is locked", 22, look.ink);
        title.setGravity(Gravity.CENTER);
        box.addView(title);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, look.dp(52));
        p.topMargin = look.dp(20);
        box.addView(look.button("Unlock", 17, look.green, look.onGreen, v -> { if (!asking) askUnlock(); }), p);
        return box;
    }
}
