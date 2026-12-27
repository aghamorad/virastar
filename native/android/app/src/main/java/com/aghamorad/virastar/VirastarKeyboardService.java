package com.aghamorad.virastar;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.inputmethodservice.InputMethodService;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Virastar System-Wide Android Keyboard (InputMethodService).
 * Features:
 * - Liquid Glass Carmine / Obsidian adaptive palette
 * - Spacious 13-style Persian selection screen/box directly inside the keyboard
 * - Live AI rewrite via Cloudflare Workers AI (or user's synced BYO Cloudflare/Gemini/Groq key)
 * - Automatic offline Persian normalization fallback + 1-tap Undo ("بازگردانی")
 * - Direct Persian voice dictation ("گفتار") + dedicated Half-Space ("نیم‌فاصله") key
 */
public class VirastarKeyboardService extends InputMethodService {

    private static final String DEFAULT_ENDPOINT = "https://virastar-edit.kharkhan.workers.dev";
    private static final String DEFAULT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

    private static class StyleMode {
        final String id;
        final String label;
        final String tagline;
        final String instruction;

        StyleMode(String id, String label, String tagline, String instruction) {
            this.id = id;
            this.label = label;
            this.tagline = tagline;
            this.instruction = instruction;
        }
    }

    private static final StyleMode[] MODES = new StyleMode[] {
        new StyleMode("tashih", "اصلاح", "غلط‌گیری و نیم‌فاصله",
            "متن فارسی را فقط اصلاح کن: غلط‌های املایی، نیم‌فاصله و نشانه‌گذاری را درست کن و معنا و لحن نویسنده را حفظ کن. فقط متن اصلاح‌شده را برگردان."),
        new StyleMode("rasmi", "رسمی", "ایمیل و پیام کاری",
            "این متن را به فارسی رسمی، مودبانه و حرفه‌ای مناسب ایمیل و مکاتبه کاری بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("edari", "اداری", "نامه و درخواست رسمی",
            "این متن را به زبان اداری رسمی و محترمانه مناسب درخواست و مکاتبه اداری بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("daneshgahi", "دانشگاهی", "علمی و پژوهشی",
            "این متن را به زبان دانشگاهی و علمی دقیق و منظم بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("hoghooghi", "حقوقی", "دادگاهی و مستدل",
            "این متن را به زبان رسمی حقوقی و قضایی با اصطلاحات دقیق حقوقی بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("khodmani", "خودمانی", "گرم و روزمره",
            "این متن را به فارسی خودمانی، طبیعی، گرم و روان مناسب پیام روزمره بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("adabi", "ادبی", "نثر خوش‌ساخت",
            "این متن را به نثر ادبی ظریف و خوش‌ساخت فارسی بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("lati", "لاتی", "تهرانی باصفا",
            "این متن را به زبان لاتی، داش‌مشتی و تهرانی صمیمی و باصفا (بدون کلمات رکیک) بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("taaroofi", "تعارفی", "ادب و احترام ایرانی",
            "این متن را با تعارف اصیل و محترمانه ایرانی و تواضع بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("pachelhkhor", "پاچه‌خواری", "تعریف اغراق‌آمیز بامزه",
            "این متن را با تعریف و تمجید اغراق‌آمیز و طنزآمیز و شیرین بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("naslezed", "نسل زد", "زبان اینترنتی امروز",
            "این متن را به زبان امروزی و اصطلاحات اینترنتی جوانان فارسی بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("shaeraneh", "شاعرانه", "ریتم و تصویر",
            "این متن را به نثر شاعرانه، آهنگین و سرشار از تصویرسازی لطیف بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        new StyleMode("divani", "دیوانی قدیم", "منشیانه قجری",
            "این متن را به نثر منشیانه و دیوانی عهد قاجار با واژگان فاخر اداری قدیم بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان.")
    };

    private static final String[] ROW_1 = {"ض", "ص", "ث", "ق", "ف", "غ", "ع", "ه", "خ", "ح", "ج", "چ"};
    private static final String[] ROW_2 = {"ش", "س", "ی", "ب", "ل", "ا", "ت", "ن", "م", "ک", "گ"};
    private static final String[] ROW_3 = {"ظ", "ط", "ز", "ر", "ذ", "د", "پ", "و", "ژ", "آ"};
    private static final String[] ROW_NUMS = {"۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹", "۰"};
    private static final String[] ROW_SYMS = {"،", "؛", "؟", "!", ".", "«", "»", ":", "–", "٪"};

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private String activeModeId = "tashih";
    private boolean numericMode = false;
    private boolean stylePickerOpen = false;
    private boolean busy = false;
    private boolean listening = false;
    private String lastOriginalText = null;
    private String lastReplacement;
    private ReviewedSelection<InputConnection> lastSource;
    private long editorEpoch, selectionEpoch;
    // Selection positions are absolute UTF-16 offsets supplied by the editor. Do not
    // rewrite by deleting a guessed number of characters around the current cursor.
    private boolean sensitiveField(){
        EditorInfo e=getCurrentInputEditorInfo(); if(e==null)return true;
        int cls=e.inputType & android.text.InputType.TYPE_MASK_CLASS;
        int v=e.inputType & android.text.InputType.TYPE_MASK_VARIATION;
        return (cls==android.text.InputType.TYPE_CLASS_TEXT && (v==android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD ||
            v==android.text.InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD || v==android.text.InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD))
            ||(cls==android.text.InputType.TYPE_CLASS_NUMBER && v==android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD)
            ||(e.imeOptions & EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING)!=0;
    }
    private ReviewedSelection<InputConnection> snapshot(boolean requireSelection){
        InputConnection ic=getCurrentInputConnection();if(ic==null||sensitiveField())return null;
        android.view.inputmethod.ExtractedTextRequest request=new android.view.inputmethod.ExtractedTextRequest();
        request.hintMaxChars=8192;request.hintMaxLines=32;
        android.view.inputmethod.ExtractedText e=ic.getExtractedText(request,0);
        if(e==null||e.text==null||e.selectionStart<0||e.selectionEnd<0||e.startOffset<0)return null;
        int lo=Math.min(e.selectionStart,e.selectionEnd),hi=Math.max(e.selectionStart,e.selectionEnd);
        if(hi>e.text.length()||hi-lo>8192||requireSelection&&hi==lo)return null;
        CharSequence selected=ic.getSelectedText(0);
        String src=selected==null?"":selected.toString();
        if(!src.contentEquals(e.text.subSequence(lo,hi)))return null;
        return new ReviewedSelection<>(ic,editorEpoch,e.startOffset+lo,e.startOffset+hi,src,e.text.subSequence(Math.max(0,lo-64),lo).toString(),e.text.subSequence(hi,Math.min(e.text.length(),hi+64)).toString());
    }
    private boolean matches(ReviewedSelection<InputConnection> a,ReviewedSelection<InputConnection> b){
        return a!=null && a.matches(b);
    }
    private void resetEditor(){
        editorEpoch++;selectionEpoch++;busy=false;lastSource=null;lastOriginalText=null;lastReplacement=null;
        if(undoBtn!=null)undoBtn.setVisibility(View.GONE);
        stopDictation();
    }
    @Override public void onStartInput(EditorInfo info,boolean restarting){super.onStartInput(info,restarting);resetEditor();}
    @Override public void onFinishInput(){resetEditor();super.onFinishInput();}
    @Override public void onFinishInputView(boolean finishingInput){resetEditor();super.onFinishInputView(finishingInput);}
    @Override public void onUpdateSelection(int os,int oe,int ns,int ne,int cs,int ce){
        super.onUpdateSelection(os,oe,ns,ne,cs,ce);
        if(os!=ns||oe!=ne)selectionEpoch++;
    }

    private SpeechRecognizer speechRecognizer;

    // Theme colors
    private boolean darkTheme = false;
    private int bgColor;
    private int sheetColor;
    private int keyColor;
    private int keySpecialColor;
    private int brandColor;
    private int inkColor;
    private int inkSoftColor;
    private int borderColor;

    // UI references
    private LinearLayout rootLayout;
    private Button stylePickerBtn;
    private Button editBtn;
    private Button undoBtn;
    private Button micBtn;
    private TextView statusLabel;
    private LinearLayout keyboardBody;
    private ScrollView stylePickerPanel;

    @Override
    public View onCreateInputView() {
        loadSavedMode();
        resolveThemeColors();
        buildUi();
        return rootLayout;
    }

    @Override
    public void onStartInputView(EditorInfo info, boolean restarting) {
        super.onStartInputView(info, restarting);
        loadSavedMode();
        updateToolbarLabels();
    }

    @Override
    public void onDestroy() {
        stopDictation();
        executor.shutdownNow();
        super.onDestroy();
    }

    private void loadSavedMode() {
        SharedPreferences prefs = getSharedPreferences(VirastarBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE);
        activeModeId = prefs.getString("activeMode", activeModeId);
    }

    private void saveActiveMode(String modeId) {
        activeModeId = modeId;
        SharedPreferences prefs = getSharedPreferences(VirastarBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString("activeMode", modeId).apply();
    }

    private StyleMode currentMode() {
        for (StyleMode m : MODES) {
            if (m.id.equals(activeModeId)) return m;
        }
        return MODES[0];
    }

    private void resolveThemeColors() {
        int nightFlags = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        darkTheme = (nightFlags == Configuration.UI_MODE_NIGHT_YES);
        if (darkTheme) {
            bgColor = Color.parseColor("#161014");
            sheetColor = Color.parseColor("#251920");
            keyColor = Color.parseColor("#32222B");
            keySpecialColor = Color.parseColor("#2A1B23");
            brandColor = Color.parseColor("#D94C64");
            inkColor = Color.parseColor("#F7EEF0");
            inkSoftColor = Color.parseColor("#BEA9B0");
            borderColor = Color.parseColor("#47303C");
        } else {
            bgColor = Color.parseColor("#EFE7DF");
            sheetColor = Color.parseColor("#FBF6F1");
            keyColor = Color.parseColor("#FFFFFF");
            keySpecialColor = Color.parseColor("#F2E8DE");
            brandColor = Color.parseColor("#9E2A3B");
            inkColor = Color.parseColor("#1E181A");
            inkSoftColor = Color.parseColor("#5C5054");
            borderColor = Color.parseColor("#DFCFC6");
        }
    }

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private GradientDrawable roundedBg(int fill, int stroke, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        if (stroke != 0) {
            d.setStroke(dp(1), stroke);
        }
        return d;
    }

    private void buildUi() {
        rootLayout = new LinearLayout(this);
        rootLayout.setOrientation(LinearLayout.VERTICAL);
        rootLayout.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        rootLayout.setBackgroundColor(bgColor);
        rootLayout.setPadding(dp(6), dp(8), dp(6), dp(10));

        // 1. Top Smart Assistant Toolbar (Style Picker Box button + Edit + Undo + Mic)
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setBackground(roundedBg(sheetColor, borderColor, 20));
        toolbar.setPadding(dp(8), dp(6), dp(8), dp(6));

        LinearLayout.LayoutParams tbParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tbParams.bottomMargin = dp(6);
        rootLayout.addView(toolbar, tbParams);

        // Style Picker Capsule Button
        stylePickerBtn = makePillButton("لحن: " + currentMode().label + " ▾", keySpecialColor, inkColor, borderColor);
        stylePickerBtn.setOnClickListener(v -> toggleStylePicker());
        LinearLayout.LayoutParams spParams = new LinearLayout.LayoutParams(
            0, dp(40), 1.3f);
        spParams.setMarginEnd(dp(6));
        toolbar.addView(stylePickerBtn, spParams);

        // Primary AI Rewrite Button
        editBtn = makePillButton("ویرایش", brandColor, Color.WHITE, 0);
        editBtn.setOnClickListener(v -> triggerMagicEdit());
        LinearLayout.LayoutParams edParams = new LinearLayout.LayoutParams(
            0, dp(40), 1.0f);
        edParams.setMarginEnd(dp(6));
        toolbar.addView(editBtn, edParams);

        // Undo Button (hidden until a rewrite happens)
        undoBtn = makePillButton("بازگردانی", keySpecialColor, brandColor, borderColor);
        undoBtn.setVisibility(View.GONE);
        undoBtn.setOnClickListener(v -> undoLastRewrite());
        LinearLayout.LayoutParams unParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, dp(40));
        unParams.setMarginEnd(dp(6));
        toolbar.addView(undoBtn, unParams);

        // Persian Voice Dictation Button
        micBtn = makePillButton("گفتار", keySpecialColor, inkColor, borderColor);
        micBtn.setOnClickListener(v -> toggleDictation());
        LinearLayout.LayoutParams micParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, dp(40));
        toolbar.addView(micBtn, micParams);

        // Optional status hint bar
        statusLabel = new TextView(this);
        statusLabel.setTextColor(inkSoftColor);
        statusLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        statusLabel.setGravity(Gravity.CENTER);
        statusLabel.setPadding(dp(8), dp(2), dp(8), dp(4));
        statusLabel.setVisibility(View.GONE);
        rootLayout.addView(statusLabel);

        // 2. Style Selection Screen / Box (13 Persian Styles Grid)
        stylePickerPanel = buildStylePickerPanel();
        stylePickerPanel.setVisibility(View.GONE);
        LinearLayout.LayoutParams pickerParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(230));
        rootLayout.addView(stylePickerPanel, pickerParams);

        // 3. Keyboard Keys Container
        keyboardBody = new LinearLayout(this);
        keyboardBody.setOrientation(LinearLayout.VERTICAL);
        rootLayout.addView(keyboardBody, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        renderKeyRows();
    }

    private ScrollView buildStylePickerPanel() {
        ScrollView scroll = new ScrollView(this);
        scroll.setBackground(roundedBg(sheetColor, borderColor, 20));
        scroll.setPadding(dp(8), dp(8), dp(8), dp(8));

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(container);

        TextView header = new TextView(this);
        header.setText("سبک نوشتار را انتخاب کنید (۱۳ لحن فارسی)");
        header.setTextColor(inkColor);
        header.setTypeface(Typeface.DEFAULT_BOLD);
        header.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        header.setPadding(dp(6), dp(4), dp(6), dp(8));
        container.addView(header);

        GridLayout grid = new GridLayout(this);
        grid.setColumnCount(2);
        grid.setUseDefaultMargins(true);
        container.addView(grid, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        for (final StyleMode mode : MODES) {
            boolean selected = mode.id.equals(activeModeId);
            LinearLayout card = new LinearLayout(this);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setPadding(dp(12), dp(10), dp(12), dp(10));
            card.setBackground(roundedBg(
                selected ? brandColor : keyColor,
                selected ? 0 : borderColor,
                14));

            TextView title = new TextView(this);
            title.setText(mode.label);
            title.setTextColor(selected ? Color.WHITE : inkColor);
            title.setTypeface(Typeface.DEFAULT_BOLD);
            title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            card.addView(title);

            TextView sub = new TextView(this);
            sub.setText(mode.tagline);
            sub.setTextColor(selected ? Color.parseColor("#FFE4E8") : inkSoftColor);
            sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            card.addView(sub);

            card.setOnClickListener(v -> {
                saveActiveMode(mode.id);
                stylePickerOpen = false;
                rebuildStylePicker();
                stylePickerPanel.setVisibility(View.GONE);
                keyboardBody.setVisibility(View.VISIBLE);
                updateToolbarLabels();
                showStatus("لحن «" + mode.label + "» انتخاب شد — برای بازنویسی دکمهٔ «ویرایش» را بزنید.");
            });

            GridLayout.LayoutParams lp = new GridLayout.LayoutParams();
            lp.width = 0;
            lp.height = ViewGroup.LayoutParams.WRAP_CONTENT;
            lp.columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f);
            lp.setMargins(dp(4), dp(4), dp(4), dp(4));
            grid.addView(card, lp);
        }

        return scroll;
    }

    private void rebuildStylePicker() {
        int idx = rootLayout.indexOfChild(stylePickerPanel);
        rootLayout.removeView(stylePickerPanel);
        stylePickerPanel = buildStylePickerPanel();
        stylePickerPanel.setVisibility(stylePickerOpen ? View.VISIBLE : View.GONE);
        LinearLayout.LayoutParams pickerParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(230));
        rootLayout.addView(stylePickerPanel, idx, pickerParams);
    }

    private void toggleStylePicker() {
        stylePickerOpen = !stylePickerOpen;
        if (stylePickerOpen) {
            rebuildStylePicker();
            stylePickerPanel.setVisibility(View.VISIBLE);
            keyboardBody.setVisibility(View.GONE);
        } else {
            stylePickerPanel.setVisibility(View.GONE);
            keyboardBody.setVisibility(View.VISIBLE);
        }
        updateToolbarLabels();
    }

    private void renderKeyRows() {
        keyboardBody.removeAllViews();
        if (!numericMode) {
            keyboardBody.addView(makeKeyRow(ROW_1, false));
            keyboardBody.addView(makeKeyRow(ROW_2, false));
            keyboardBody.addView(makeKeyRow(ROW_3, true));
        } else {
            keyboardBody.addView(makeKeyRow(ROW_NUMS, false));
            keyboardBody.addView(makeKeyRow(ROW_SYMS, true));
        }
        keyboardBody.addView(makeBottomRow());
    }

    private LinearLayout makeKeyRow(String[] chars, boolean withBackspace) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(46));
        rowParams.bottomMargin = dp(5);
        row.setLayoutParams(rowParams);

        for (final String ch : chars) {
            Button btn = makeKeyButton(ch, keyColor, inkColor, 18);
            btn.setOnClickListener(v -> commit(ch));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
            lp.setMargins(dp(2), 0, dp(2), 0);
            row.addView(btn, lp);
        }

        if (withBackspace) {
            Button del = makeKeyButton("⌫", keySpecialColor, brandColor, 16);
            del.setOnClickListener(v -> {
                InputConnection ic = getCurrentInputConnection();
                if (ic != null) ic.deleteSurroundingText(1, 0);
            });
            del.setOnLongClickListener(v -> {
                InputConnection ic = getCurrentInputConnection();
                if (ic != null) ic.deleteSurroundingText(16, 0);
                return true;
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1.35f);
            lp.setMargins(dp(2), 0, dp(2), 0);
            row.addView(del, lp);
        }
        return row;
    }

    private LinearLayout makeBottomRow() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER);
        row.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46)));

        // Numbers/Alpha switch
        Button numBtn = makeKeyButton(numericMode ? "الفبا" : "۱۲۳", keySpecialColor, inkColor, 12);
        numBtn.setOnClickListener(v -> {
            numericMode = !numericMode;
            renderKeyRows();
        });
        addBottomKey(row, numBtn, 1.15f);

        // Next Keyboard (System IME picker)
        Button globeBtn = makeKeyButton("زبان", keySpecialColor, inkColor, 12);
        globeBtn.setOnClickListener(v -> {
            InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) imm.showInputMethodPicker();
        });
        addBottomKey(row, globeBtn, 1.0f);

        // Prominent Half-Space (نیم‌فاصله)
        Button zwnjBtn = makeKeyButton("نیم‌فاصله", keySpecialColor, brandColor, 12);
        zwnjBtn.setOnClickListener(v -> commit("\u200C"));
        addBottomKey(row, zwnjBtn, 1.45f);

        // Spacebar
        Button spaceBtn = makeKeyButton("فاصله", keyColor, inkColor, 13);
        spaceBtn.setOnClickListener(v -> commit(" "));
        addBottomKey(row, spaceBtn, 2.5f);

        // Comma & Period
        Button commaBtn = makeKeyButton("،", keyColor, inkColor, 18);
        commaBtn.setOnClickListener(v -> commit("،"));
        addBottomKey(row, commaBtn, 0.85f);

        Button dotBtn = makeKeyButton(".", keyColor, inkColor, 18);
        dotBtn.setOnClickListener(v -> commit("."));
        addBottomKey(row, dotBtn, 0.85f);

        // Return
        Button enterBtn = makeKeyButton("↵", brandColor, Color.WHITE, 17);
        enterBtn.setOnClickListener(v -> {
            InputConnection ic = getCurrentInputConnection();
            if (ic != null) ic.commitText("\n", 1);
        });
        addBottomKey(row, enterBtn, 1.15f);

        return row;
    }

    private void addBottomKey(LinearLayout row, Button btn, float weight) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, weight);
        lp.setMargins(dp(2), 0, dp(2), 0);
        row.addView(btn, lp);
    }

    private Button makeKeyButton(String title, int fill, int textColor, int sp) {
        Button b = new Button(this);
        b.setText(title);
        b.setAllCaps(false);
        b.setTextColor(textColor);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setPadding(0, 0, 0, 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setMinHeight(0);
        b.setMinimumHeight(0);
        b.setBackground(roundedBg(fill, borderColor, 11));
        return b;
    }

    private Button makePillButton(String title, int fill, int textColor, int stroke) {
        Button b = new Button(this);
        b.setText(title);
        b.setAllCaps(false);
        b.setTextColor(textColor);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setPadding(dp(10), 0, dp(10), 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setMinHeight(0);
        b.setMinimumHeight(0);
        b.setBackground(roundedBg(fill, stroke, 20));
        return b;
    }

    private void commit(String text) {
        InputConnection ic = getCurrentInputConnection();
        if (ic != null) ic.commitText(text, 1);
    }

    private void updateToolbarLabels() {
        if (stylePickerBtn != null) {
            stylePickerBtn.setText((stylePickerOpen ? "بستن لحن‌ها ▴" : "لحن: " + currentMode().label + " ▾"));
        }
        if (editBtn != null) {
            editBtn.setText(busy ? "در حال ویرایش…" : "ویرایش");
            editBtn.setEnabled(!busy);
        }
        if (micBtn != null) {
            micBtn.setText(listening ? "توقف ضبط" : "گفتار");
            micBtn.setBackground(roundedBg(listening ? brandColor : keySpecialColor, listening ? 0 : borderColor, 20));
            micBtn.setTextColor(listening ? Color.WHITE : inkColor);
        }
    }

    private Runnable hideStatusRunnable;

    private void showStatus(String msg) {
        if (statusLabel == null) return;
        statusLabel.setText(msg);
        statusLabel.setVisibility(View.VISIBLE);
        if (hideStatusRunnable != null) {
            mainHandler.removeCallbacks(hideStatusRunnable);
        }
        hideStatusRunnable = () -> {
            if (statusLabel != null) statusLabel.setVisibility(View.GONE);
        };
        mainHandler.postDelayed(hideStatusRunnable, 3500);
    }

    // =========================================================================
    // Live AI Rewrite inside any Android App + 1-Tap Undo
    // =========================================================================

    private void triggerMagicEdit() {
        if (busy) return;
        final ReviewedSelection<InputConnection> origin=snapshot(true);
        if(origin==null||origin.text.trim().isEmpty()){
            showStatus("در یک کادر متنی عادی، بخش موردنظر را انتخاب کنید.");return;
        }
        final String source=origin.text;
        final long revision=selectionEpoch;
        final StyleMode mode = currentMode();
        busy = true;
        updateToolbarLabels();
        showStatus("در حال ویرایش به سبک «" + mode.label + "»…");

        executor.execute(() -> {
            String rewritten;
            boolean usedAi = false;
            try {
                rewritten = callVirastarAi(source, mode);
                usedAi = true;
            } catch (Exception e) {
                rewritten = offlinePolish(source);
            }

            final String finalText = rewritten;
            final boolean aiOk = usedAi;
            mainHandler.post(() -> {
                if(origin.epoch!=editorEpoch)return;
                busy = false;
                ReviewedSelection<InputConnection> now=snapshot(true);
                if(selectionEpoch==revision && matches(origin,now) && finalText!=null && !finalText.isEmpty() && !source.equals(finalText) && now.connection.commitText(finalText,1)){
                    lastSource=origin;lastOriginalText=source;lastReplacement=finalText;
                    if (undoBtn != null) undoBtn.setVisibility(View.VISIBLE);
                    showStatus(aiOk
                        ? "متن با هوش مصنوعی به سبک «" + mode.label + "» ویرایش شد."
                        : "آفلاین: نیم‌فاصله و نشانه‌گذاری متن اصلاح شد.");
                } else showStatus("متن تغییر نکرد؛ در صورت نیاز دوباره انتخاب کنید.");
                updateToolbarLabels();
            });
        });
    }

    private void undoLastRewrite() {
        ReviewedSelection<InputConnection> now=snapshot(true);
        if(lastSource==null||now==null||lastSource.epoch!=now.epoch||lastSource.connection!=now.connection||
            !lastSource.canUndo(now,lastReplacement)){
            showStatus("برای بازگردانی، همان بخش ویرایش‌شده را انتخاب کنید.");return;
        }
        if(!now.connection.commitText(lastOriginalText,1))return;
        lastOriginalText=null;lastReplacement=null;lastSource=null;
        if (undoBtn != null) undoBtn.setVisibility(View.GONE);
        showStatus("متن اصلی بازگردانده شد.");
    }

    private String callVirastarAi(String input, StyleMode mode) throws Exception {
        SharedPreferences prefs = getSharedPreferences(VirastarBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE);
        String endpoint = prefs.getString("endpoint", "");
        if(endpoint==null)endpoint="";
        String backend = prefs.getString("backend", "rules");
        String model = prefs.getString("model", DEFAULT_MODEL);
        String cfAccountId=KeyboardSecrets.get(prefs,"cloudflareAccountId"), cfApiToken=KeyboardSecrets.get(prefs,"cloudflareApiToken");
        String geminiKey=KeyboardSecrets.get(prefs,"geminiApiKey");
        String systemPrompt = mode.instruction
            + "\nفقط یک نسخهٔ نهایی برگردان؛ هیچ توضیح، مقدمه، گیومه یا مارک‌داون اضافه نکن. اعداد و اسامی را حفظ کن.";
        String userPrompt = "متن زیر را فقط به سبک «" + mode.label + "» بازنویسی کن:\n\n" + input;

        // Direct Gemini if configured
        if ("direct-gemini".equals(backend) && geminiKey != null && !geminiKey.trim().isEmpty()) {
            URL url = new URL("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent");
            JSONObject payload = new JSONObject();
            payload.put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", systemPrompt))));
            payload.put("contents", new JSONArray().put(new JSONObject().put("role", "user").put("parts", new JSONArray().put(new JSONObject().put("text", userPrompt)))));
            payload.put("generationConfig", new JSONObject().put("temperature", 0.3).put("maxOutputTokens", 1024));
            String resp = postJson(url, payload.toString(), "x-goog-api-key", geminiKey.trim());
            JSONObject obj = new JSONObject(resp);
            String out = obj.getJSONArray("candidates").getJSONObject(0)
                .getJSONObject("content").getJSONArray("parts").getJSONObject(0).getString("text");
            return cleanModelOutput(out);
        }

        if (!("workersai".equals(backend)||"gemini".equals(backend)||"custom-worker".equals(backend)||"byo-cloudflare".equals(backend)||"direct-groq".equals(backend)))
            throw new java.io.IOException("No matching online keyboard route");
        endpoint="custom-worker".equals(backend)?endpoint:DEFAULT_ENDPOINT;
        // Named public provider, explicit custom worker, or direct BYO provider.
        URL url = new URL(endpoint.trim());
        JSONObject payload = new JSONObject();
        payload.put("backend", "gemini".equals(backend) ? "gemini" : "workersai");
        payload.put("model", (model != null && !model.isEmpty()) ? model : DEFAULT_MODEL);
        payload.put("stream", false);
        payload.put("temperature", 0.3);
        JSONArray messages = new JSONArray();
        messages.put(new JSONObject().put("role", "system").put("content", systemPrompt));
        messages.put(new JSONObject().put("role", "user").put("content", userPrompt));
        payload.put("messages", messages);

        String h=null,v=null;
        if("byo-cloudflare".equals(backend)){
            if(!cfAccountId.matches("[0-9a-fA-F]{32}")||cfApiToken.isEmpty()||model==null||!model.matches("@cf/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+")||model.contains(".."))throw new java.io.IOException("Invalid Cloudflare settings");
            url=new URL("https://api.cloudflare.com/client/v4/accounts/"+cfAccountId+"/ai/run/"+model);
            h="Authorization";v="Bearer "+cfApiToken;payload.remove("backend");payload.remove("model");
        } else if("direct-groq".equals(backend)){
            String token=KeyboardSecrets.get(prefs,"groqApiKey");if(token.isEmpty())throw new java.io.IOException("Missing Groq key");
            url=new URL("https://api.groq.com/openai/v1/chat/completions");h="Authorization";v="Bearer "+token;payload.remove("backend");payload.put("model","llama-3.3-70b-versatile");
        }
        String resp=postJson(url,payload.toString(),h,v);
        if("byo-cloudflare".equals(backend))return cleanModelOutput(new JSONObject(resp).getJSONObject("result").getString("response"));
        JSONObject obj = new JSONObject(resp);
        String out = obj.getJSONArray("choices").getJSONObject(0)
            .getJSONObject("message").getString("content");
        return cleanModelOutput(out);
    }

    private String postJson(URL url, String body, String header, String value) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        if(!"https".equals(url.getProtocol())||url.getUserInfo()!=null||url.getHost().isEmpty())throw new java.io.IOException("HTTPS required");
        conn.setInstanceFollowRedirects(false);
        conn.setRequestMethod("POST");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(25000);
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        if(header!=null&&value!=null)conn.setRequestProperty(header,value);
        try {
        try (OutputStream os = conn.getOutputStream()) {
            os.write(body.getBytes(StandardCharsets.UTF_8));
        }
        int code = conn.getResponseCode();
        if(code<200||code>=300||conn.getContentLengthLong()>1048576)throw new java.io.IOException("Invalid response");
        try(InputStream in=conn.getInputStream();java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()){
            int n;byte[] buf=new byte[8192];while((n=in.read(buf))!=-1){if(out.size()+n>1048576)throw new java.io.IOException("Response too long");out.write(buf,0,n);}
            return out.toString("UTF-8");
        }
        }finally{conn.disconnect();}
    }

    private String cleanModelOutput(String raw) {
        if (raw == null) return "";
        String t=raw.replaceAll("(?s)<think>.*?</think>","");
        if(t.trim().isEmpty())return "";
        // Preserve the author’s quotation marks.
        return t.length()<=32768?t:"";
    }

    private String offlinePolish(String input) {
        return OfflinePersianNormalizer.normalize(input);
    }

    // =========================================================================
    // Direct Persian Voice Dictation inside the Android Keyboard
    // =========================================================================

    private void toggleDictation() {
        if (listening) {
            stopDictation();
            return;
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            showStatus("ابتدا یک‌بار داخل برنامهٔ ویراستار اجازهٔ میکروفون را بدهید.");
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            showStatus("تشخیص گفتار سیستم روی این گوشی فعال نیست.");
            return;
        }

        final ReviewedSelection<InputConnection> origin=snapshot(false);
        if(origin==null){showStatus("گفتار در این کادر متن در دسترس نیست.");return;}
        final long revision=selectionEpoch;
        mainHandler.post(() -> {
            if(!matches(origin,snapshot(false))||revision!=selectionEpoch)return;
            stopDictation();
            try {
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
                final SpeechRecognizer session=speechRecognizer;
                speechRecognizer.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {
                        showStatus("در حال گوش دادن به فارسی… صحبت کنید.");
                    }
                    @Override public void onBeginningOfSpeech() {}
                    @Override public void onRmsChanged(float rmsdB) {}
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() {}

                    @Override public void onError(int error) {
                        if(speechRecognizer!=session)return;
                        listening = false;
                        updateToolbarLabels();
                        showStatus("صدایی تشخیص داده نشد؛ دوباره بزنید.");
                    }

                    @Override public void onResults(Bundle results) {
                        if(speechRecognizer!=session)return;
                        listening = false;
                        List<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (matches != null && !matches.isEmpty() && revision==selectionEpoch && matches(origin,snapshot(false))) {
                            String spoken = offlinePolish(matches.get(0));
                            commit(spoken + " ");
                            showStatus("گفتار درج شد.");
                        }
                        updateToolbarLabels();
                    }

                    @Override public void onPartialResults(Bundle partialResults) {}
                    @Override public void onEvent(int eventType, Bundle params) {}
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fa-IR");
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "fa-IR");
                speechRecognizer.startListening(intent);
                listening = true;
                updateToolbarLabels();
            } catch (Exception e) {
                listening = false;
                updateToolbarLabels();
                showStatus("شروع گفتار ناموفق بود.");
            }
        });
    }

    private void stopDictation() {
        listening = false;
        if (speechRecognizer != null) {
            try {
                speechRecognizer.stopListening();
                speechRecognizer.destroy();
            } catch (Exception ignored) {}
            speechRecognizer = null;
        }
        updateToolbarLabels();
    }
}
