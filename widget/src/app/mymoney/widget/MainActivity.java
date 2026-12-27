package app.mymoney.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Shown when the widget app itself is opened: one button to place the widget. */
public class MainActivity extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        int gap = Math.round(24 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(gap, gap, gap, gap);

        final TextView text = new TextView(this);
        text.setTextSize(18);
        text.setPadding(0, 0, 0, gap);
        text.setText("Put quick expense buttons on your home screen.\n\nMake the widget taller to see a second row.");
        box.addView(text);

        Button add = new Button(this);
        add.setText("Add the widget");
        add.setOnClickListener(v -> {
            AppWidgetManager m = getSystemService(AppWidgetManager.class);
            if (!m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new ComponentName(this, QuickWidget.class), null, null))
                text.setText("Your home screen needs it done by hand:\n\n1. Hold an empty place on the home screen.\n2. Tap Widgets.\n3. Find My Money Widget and drag it out.");
        });
        box.addView(add);

        Button test = new Button(this);
        test.setText("Test: open quick expense");
        test.setOnClickListener(v -> startActivity(new Intent(this, OpenActivity.class).setData(Uri.parse(OpenActivity.APP + "?add=expense"))));
        box.addView(test);
        setContentView(box);
    }
}
