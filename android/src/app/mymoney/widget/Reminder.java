package app.mymoney.widget;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** "Anything missed today?" once a day, only when switched on in Settings. */
public class Reminder extends BroadcastReceiver {
    private static final String CHANNEL = "daily", FIRE = "app.mymoney.REMIND";

    @Override public void onReceive(Context c, Intent i) {
        if (FIRE.equals(i.getAction()) && !Store.settings(c).getString("remind", "").isEmpty()) show(c);
        else QuickWidget.refreshSoon(c); // another day may have started
        schedule(c); // after a restart or a clock change, and for the next day
    }

    static void schedule(Context c) {
        AlarmManager m = c.getSystemService(AlarmManager.class);
        PendingIntent p = PendingIntent.getBroadcast(c, 1, new Intent(c, Reminder.class).setAction(FIRE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String time = Store.settings(c).getString("remind", "");
        if (time.isEmpty()) m.cancel(p);
        else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, Entries.next(LocalDateTime.now(), time).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), p);
    }

    private static void show(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(CHANNEL, "Daily reminder", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, 2, MainActivity.intent(c, "?add=expense").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        m.notify(1, new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.notify).setColor(0xFF0D5442)
            .setContentTitle("Anything missed today?").setContentText("Tap to add it.").setContentIntent(open).setAutoCancel(true).build());
    }
}
