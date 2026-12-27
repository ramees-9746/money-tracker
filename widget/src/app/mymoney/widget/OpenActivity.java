package app.mymoney.widget;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;
import java.util.List;

/** Opens My Money and hands over the entries saved on the widget. It has no screen of its own. */
public class OpenActivity extends Activity {
    static final String APP = "https://ramees-9746.github.io/money-tracker/";

    static Intent intent(Context c, String query) {
        return new Intent(c, OpenActivity.class).setData(Uri.parse(APP + query));
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Uri link = getIntent().getData();
        if (link == null || !link.toString().startsWith(APP)) link = Uri.parse(APP);
        List<Entries.Entry> send = Store.read(this).toSend(System.currentTimeMillis());
        link = Uri.parse(link + Entries.link(Store.key(this), send));
        // The money data belongs to Chrome, so another browser would show an empty app.
        // First choice: the installed app. Second: Chrome.
        if (openInstalled(link) || open(view(link).setPackage("com.android.chrome"))) Store.markSent(this, send);
        else Toast.makeText(this, "Install My Money from Chrome first.", Toast.LENGTH_LONG).show();
        finish();
    }

    private static Intent view(Uri link) {
        return new Intent(Intent.ACTION_VIEW, link).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    private boolean openInstalled(Uri link) {
        for (ResolveInfo r : getPackageManager().queryIntentActivities(view(link), PackageManager.MATCH_ALL))
            if (r.activityInfo.packageName.startsWith("org.chromium.webapk.")
                && open(view(link).setClassName(r.activityInfo.packageName, r.activityInfo.name))) return true;
        return false;
    }

    private boolean open(Intent i) {
        try { startActivity(i); return true; } catch (ActivityNotFoundException | SecurityException e) { return false; }
    }
}
