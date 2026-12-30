package app.mymoney.widget;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup.LayoutParams;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.List;

/** The number keys that open over the home screen. Saving does not open the My Money screen. */
public class EntryActivity extends Activity {
    private static final int FULL = LayoutParams.MATCH_PARENT, WRAP = LayoutParams.WRAP_CONTENT;
    private Look look;
    private Entries all;
    private String type, category, typed = "";
    private boolean saved;
    private LinearLayout panel, recent, chips;
    private HorizontalScrollView chipScroll;
    private TextView title, amount, save;

    static Intent intent(Context c, String type, String category) {
        return new Intent(c, EntryActivity.class).putExtra("type", type).putExtra("category", category)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK); // a second tap starts fresh
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        look = new Look(this);
        all = Store.read(this);
        type = "income".equals(getIntent().getStringExtra("type")) ? "income" : "expense";
        category = getIntent().getStringExtra("category");
        if (state != null) { typed = state.getString("typed", ""); category = state.getString("category"); }

        FrameLayout outside = new FrameLayout(this);
        outside.setOnClickListener(v -> finish());
        ScrollView scroll = new ScrollView(this); // for a phone held sideways
        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setClickable(true); // a tap between two buttons must not close it
        panel.setPadding(look.dp(16), look.dp(12), look.dp(16), look.dp(16));
        GradientDrawable back = new GradientDrawable();
        float r = look.dp(26);
        back.setColor(look.page);
        back.setCornerRadii(new float[] {r, r, r, r, 0, 0, 0, 0});
        panel.setBackground(back);
        scroll.addView(panel, new ScrollView.LayoutParams(FULL, WRAP));
        outside.addView(scroll, new FrameLayout.LayoutParams(FULL, WRAP, Gravity.BOTTOM));
        setContentView(outside);
        build();
        update();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("typed", typed);
        state.putString("category", category);
    }

    private void build() {
        LinearLayout top = row();
        title = look.text("", 17, look.ink);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        top.addView(title, new LinearLayout.LayoutParams(0, WRAP, 1));
        TextView close = look.button("✕", 18, look.page, look.soft, v -> finish());
        close.setContentDescription("Close");
        top.addView(close);
        panel.addView(top);

        amount = look.text("", 44, look.ink);
        amount.setTypeface(Typeface.DEFAULT_BOLD);
        amount.setGravity(Gravity.CENTER);
        amount.setSingleLine(true);
        panel.addView(amount, new LinearLayout.LayoutParams(FULL, WRAP));

        recent = row();
        recent.setGravity(Gravity.CENTER);
        panel.addView(recent, space(4));

        chips = row();
        chipScroll = new HorizontalScrollView(this);
        chipScroll.setHorizontalScrollBarEnabled(false);
        chipScroll.addView(chips);
        panel.addView(chipScroll, space(8));

        for (String keys : new String[] {"123", "456", "789", ".0⌫"}) {
            LinearLayout line = row();
            for (int i = 0; i < 3; i++) {
                String key = keys.substring(i, i + 1);
                TextView b = look.button(key, 24, look.card, look.ink, v -> {
                    v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                    typed = Entries.press(typed, key);
                    update();
                });
                if (key.equals("⌫")) {
                    b.setContentDescription("Delete last digit");
                    b.setOnLongClickListener(v -> { typed = ""; update(); return true; });
                }
                LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, look.dp(52), 1);
                p.setMargins(look.dp(3), 0, look.dp(3), 0);
                line.addView(b, p);
            }
            panel.addView(line, space(6));
        }

        save = look.button("", 17, look.green, look.onGreen, v -> save(Entries.value(typed)));
        save.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams p = space(10);
        p.height = look.dp(54);
        panel.addView(save, p);
        TextView more = look.button("Other date or a note: open the app", 14, look.page, look.soft, v -> {
            startActivity(MainActivity.intent(this, "?add=" + type + "&amount=" + typed + (category == null ? "" : "&cat=" + Uri.encode(category))));
            finish();
        });
        panel.addView(more, space(2));
    }

    private void update() {
        title.setText(category == null ? type.equals("income") ? "Income" : "Expense" : QuickWidget.emoji(category) + "  " + category);
        amount.setText(typed.isEmpty() ? "0" : typed);
        amount.setTextColor(typed.isEmpty() ? look.soft : look.ink);

        // One tap on an amount used before saves it at once.
        recent.removeAllViews();
        List<Long> before = category == null || !typed.isEmpty() ? java.util.Collections.<Long>emptyList() : all.recentAmounts(type, category, 4);
        for (long v : before) {
            TextView b = look.button(Entries.text(v), 16, look.card, look.green, x -> save(v));
            b.setContentDescription("Save " + Entries.text(v));
            recent.addView(b, chipSpace());
        }

        if (chips.getChildCount() == 0) for (String name : all.categories(type, Store.ownCategories(this, type))) {
            TextView b = look.button(QuickWidget.emoji(name) + " " + name, 14, look.card, look.ink, v -> { category = name; update(); });
            b.setTag(name);
            chips.addView(b, chipSpace());
        }
        for (int i = 0; i < chips.getChildCount(); i++) {
            TextView b = (TextView) chips.getChildAt(i);
            boolean on = b.getTag().equals(category);
            if (on == b.isSelected()) continue;
            b.setSelected(on);
            b.setTextColor(on ? look.onGreen : look.ink);
            b.setBackground(Look.shape(on ? look.green : look.card, look.dp(16)));
            if (on) chipScroll.post(() -> chipScroll.smoothScrollTo(b.getLeft() - look.dp(40), 0));
        }

        boolean ready = Entries.value(typed) > 0 && category != null;
        save.setEnabled(ready);
        save.setAlpha(ready ? 1f : .45f);
        save.setText(ready ? "Save " + Entries.text(Entries.value(typed)) : Entries.value(typed) > 0 ? "Choose a category" : "Type an amount");
    }

    private void save(long value) {
        if (saved || value <= 0 || category == null) return;
        String id = Store.add(this, type, category, value);
        if (id == null) { save.setText("Could not save. Is the phone full?"); return; }
        saved = true;
        panel.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);

        // A short "Saved" line with Undo. It closes by itself.
        panel.removeAllViews();
        LinearLayout line = row();
        line.addView(look.text("✓  " + Entries.text(value) + " · " + category, 18, look.ink), new LinearLayout.LayoutParams(0, WRAP, 1));
        line.addView(look.button("Undo", 16, look.card, look.green, v -> { Store.remove(this, id); finish(); }));
        panel.addView(line);
        panel.announceForAccessibility("Saved");
        panel.postDelayed(this::finish, 2500);
    }

    private LinearLayout row() {
        LinearLayout l = new LinearLayout(this);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    private LinearLayout.LayoutParams space(int above) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(FULL, WRAP);
        p.topMargin = look.dp(above);
        return p;
    }

    private LinearLayout.LayoutParams chipSpace() {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(WRAP, WRAP);
        p.setMargins(look.dp(3), 0, look.dp(3), 0);
        return p;
    }
}
