package app.mymoney.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

/** The home screen buttons. A second row shows when the widget is made taller. */
public class QuickWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id, m.getAppWidgetOptions(id));
    }

    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle size) {
        draw(c, m, id, size);
    }

    private static void draw(Context c, AppWidgetManager m, int id, Bundle size) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        // maxHeight is the height in portrait
        v.setViewVisibility(R.id.second, size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) >= 120 ? View.VISIBLE : View.GONE);
        button(c, v, R.id.add, "?add=expense");
        button(c, v, R.id.food, "?add=expense&cat=Food");
        button(c, v, R.id.groceries, "?add=expense&cat=Groceries");
        button(c, v, R.id.travel, "?add=expense&cat=Travel");
        button(c, v, R.id.fuel, "?add=expense&cat=Fuel");
        button(c, v, R.id.shopping, "?add=expense&cat=Shopping");
        button(c, v, R.id.bills, "?add=expense&cat=Bills");
        button(c, v, R.id.income, "?add=income");
        button(c, v, R.id.lent, "?add=lent");
        button(c, v, R.id.open, "");
        m.updateAppWidget(id, v);
    }

    private static void button(Context c, RemoteViews v, int view, String query) {
        Intent i = new Intent(c, OpenActivity.class).setData(Uri.parse(OpenActivity.APP + query))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        v.setOnClickPendingIntent(view, PendingIntent.getActivity(c, view, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }
}
