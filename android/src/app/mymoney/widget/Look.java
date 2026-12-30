package app.mymoney.widget;

import android.content.Context;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.TextView;

/** Colours and small building blocks, the same look as My Money. */
final class Look {
    final Context c;
    final boolean dark;
    final int page, card, ink, soft, green, onGreen;

    Look(Context c) {
        this.c = c;
        dark = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        page = dark ? 0xFF16201C : 0xFFFFFFFF;
        card = dark ? 0xFF24302B : 0xFFEDF1EE;
        ink = dark ? 0xFFF1F5F2 : 0xFF14201B;
        soft = dark ? 0xFFA9B8B0 : 0xFF55645C;
        green = dark ? 0xFF7FD6B4 : 0xFF0D5442;
        onGreen = dark ? 0xFF06281E : 0xFFFFFFFF;
    }

    int dp(float v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }

    static Drawable shape(int color, float radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(radius);
        return d;
    }

    TextView text(String s, float size, int color) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(color);
        return t;
    }

    TextView button(String s, float size, int back, int color, View.OnClickListener tap) {
        TextView t = text(s, size, color);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(14), 0, dp(14), 0);
        t.setSingleLine(true);
        t.setMinHeight(dp(44)); // after setSingleLine, which clears it
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33808080), shape(back, dp(16)), null));
        t.setOnClickListener(tap);
        return t;
    }
}
