package app.mymoney.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;

/** The home screen buttons and what I spent today. A second row shows when the widget is made taller. */
public class QuickWidget extends AppWidgetProvider {
    private static final String NEW_DAY = "app.mymoney.NEW_DAY";

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id, m.getAppWidgetOptions(id));
        nextDay(c);
    }

    @Override public void onReceive(Context c, Intent i) {
        if (NEW_DAY.equals(i.getAction())) refresh(c); else super.onReceive(c, i);
    }

    static void refreshSoon(Context c) {
        Context app = c.getApplicationContext();
        Copies.later(() -> refresh(app));
    }

    static void refresh(Context c) {
        AppWidgetManager m = c.getSystemService(AppWidgetManager.class);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, QuickWidget.class));
        for (int id : ids) draw(c, m, id, m.getAppWidgetOptions(id));
        if (ids.length > 0) nextDay(c);
    }

    /** Starts again from 0 at midnight, without waking the phone. */
    private static void nextDay(Context c) {
        PendingIntent p = PendingIntent.getBroadcast(c, 3, new Intent(c, QuickWidget.class).setAction(NEW_DAY), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        long at = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 2000;
        c.getSystemService(AlarmManager.class).set(AlarmManager.RTC, at, p);
    }

    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle size) {
        draw(c, m, id, size);
    }

    static String emoji(String category) {
        switch (category) {
            case "Food": return "🍽️";
            case "Groceries": return "🛒";
            case "Travel": return "🚌";
            case "Fuel": return "⛽";
            case "Bills": return "🧾";
            case "Rent": return "🏠";
            case "Shopping": return "🛍️";
            case "Health": return "💊";
            case "Education": return "📚";
            case "Family": return "👪";
            case "Fun": return "🎬";
            case "EMI": case "Interest": return "🏦";
            case "Insurance": return "🛡️";
            case "Salary": return "💼";
            case "Business": return "🏪";
            case "Freelance": return "💻";
            case "Gift": return "🎁";
            case "Other income": return "💰";
            case "Other": return "📦";
            default: return "🏷️";
        }
    }

    private static void draw(Context c, AppWidgetManager m, int id, Bundle size) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        // maxHeight is the height in portrait
        v.setViewVisibility(R.id.second, size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) >= 120 ? View.VISIBLE : View.GONE);
        button(c, v, R.id.add, EntryActivity.intent(c, "expense", null));
        button(c, v, R.id.food, EntryActivity.intent(c, "expense", "Food"));
        button(c, v, R.id.groceries, EntryActivity.intent(c, "expense", "Groceries"));
        button(c, v, R.id.travel, EntryActivity.intent(c, "expense", "Travel"));
        button(c, v, R.id.fuel, EntryActivity.intent(c, "expense", "Fuel"));
        button(c, v, R.id.shopping, EntryActivity.intent(c, "expense", "Shopping"));
        button(c, v, R.id.bills, EntryActivity.intent(c, "expense", "Bills"));
        button(c, v, R.id.income, EntryActivity.intent(c, "income", null));
        button(c, v, R.id.lent, MainActivity.intent(c, "?add=lent")); // needs a person, so it opens the app
        button(c, v, R.id.open, MainActivity.intent(c, ""));
        String spent = Store.settings(c).getBoolean("today", true) ? Store.spentToday(c) : null;
        v.setTextViewText(R.id.open, spent == null ? "📊\nOpen" : spent + "\ntoday");
        v.setContentDescription(R.id.open, spent == null ? "Open My Money" : "Spent today " + spent + ". Open My Money");
        m.updateAppWidget(id, v);
    }

    private static void button(Context c, RemoteViews v, int view, Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(view, PendingIntent.getActivity(c, view, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }
}
