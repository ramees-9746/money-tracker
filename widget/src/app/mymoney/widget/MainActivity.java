package app.mymoney.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Shown when the widget app itself is opened: the entries not in My Money yet, and a button to place the widget. */
public class MainActivity extends Activity {
    private Look look;
    private LinearLayout box;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        look = new Look(this);
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(look.dp(20), look.dp(24), look.dp(20), look.dp(24));
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(look.page);
        scroll.addView(box);
        setContentView(scroll);
    }

    @Override protected void onResume() { super.onResume(); show(); }

    private void show() {
        box.removeAllViews();
        Entries all = Store.read(this);
        int n = all.waiting();
        TextView head = look.text(n == 0 ? "Nothing waiting" : n + " waiting for My Money", 22, look.ink);
        head.setTypeface(Typeface.DEFAULT_BOLD);
        box.addView(head);
        TextView about = look.text(n == 0 ? "What you save on the widget goes into My Money when you tap Open on the widget."
            : "They go in when you tap Open here or on the widget.", 15, look.soft);
        about.setPadding(0, look.dp(6), 0, look.dp(12));
        box.addView(about);

        for (int i = all.list.size() - 1; i >= 0; i--) {
            Entries.Entry e = all.list.get(i);
            if (e.sent) continue;
            LinearLayout line = new LinearLayout(this);
            line.setGravity(Gravity.CENTER_VERTICAL);
            line.addView(look.text(QuickWidget.emoji(e.category) + "  " + Entries.text(e.amount) + " · " + e.category + "\n" + e.date, 16, look.ink), new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            line.addView(look.button("Remove", 14, look.card, look.soft, v -> { Store.remove(this, e.id); show(); }));
            line.setPadding(0, look.dp(6), 0, look.dp(6));
            box.addView(line);
        }

        add(look.button("Open My Money", 17, look.green, look.onGreen, v -> startActivity(OpenActivity.intent(this, ""))));
        add(look.button("Try the number keys", 16, look.card, look.ink, v -> startActivity(EntryActivity.intent(this, "expense", "Food"))));
        TextView help = look.text("", 15, look.ink);
        add(look.button("Add the widget to the home screen", 16, look.card, look.ink, v -> {
            AppWidgetManager m = getSystemService(AppWidgetManager.class);
            if (!m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new ComponentName(this, QuickWidget.class), null, null))
                help.setText("Your home screen needs it done by hand:\n\n1. Hold an empty place on the home screen.\n2. Tap Widgets.\n3. Find My Money Widget and drag it out.");
        }));
        add(help);
    }

    private void add(TextView v) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        p.topMargin = look.dp(12);
        box.addView(v, p);
    }
}
