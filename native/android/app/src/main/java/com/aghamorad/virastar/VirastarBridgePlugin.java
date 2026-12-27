package com.aghamorad.virastar;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.view.inputmethod.InputMethodInfo;
import android.view.inputmethod.InputMethodManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.List;

// Bridges Virastar web settings with the native Android InputMethodService keyboard
// via private SharedPreferences, and provides 1-tap keyboard setup intents.

@CapacitorPlugin(name = "VirastarBridge")
public class VirastarBridgePlugin extends Plugin {
    public static final String PREFS_NAME = "virastar_shared_prefs";

    @PluginMethod
    public void syncSettings(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        String backend=call.getString("backend","rules");
        String[] keys={"endpoint","model","activeMode","dictationEngine","dictationLanguage"};
        for(String k:keys) {String v=call.getString(k);if(v!=null)editor.putString(k,v);}
        String[][] secrets={{"cloudflareAccountId","byo-cloudflare"},{"cloudflareApiToken","byo-cloudflare"},
            {"geminiApiKey","direct-gemini"},{"groqApiKey","direct-groq"}};
        try {
            for(String[] pair:secrets) KeyboardSecrets.put(editor,pair[0],backend.equals(pair[1])?call.getString(pair[0],""):"");
            if(!editor.putString("backend",backend).commit()) throw new java.io.IOException("Settings write failed");
        } catch(Exception e) {
            SharedPreferences.Editor safe=prefs.edit().putString("backend","rules");
            for(String[] pair:secrets)safe.remove(pair[0]).remove("sealed."+pair[0]);
            safe.apply();call.reject("کلیدهای کیبورد ذخیره نشد.");return;
        }
        call.resolve();
    }

    @PluginMethod
    public void openKeyboardSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_INPUT_METHOD_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("باز کردن تنظیمات کیبورد ممکن نشد");
        }
    }

    @PluginMethod
    public void showKeyboardPicker(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            try {
                InputMethodManager imm = (InputMethodManager) getContext().getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null) {
                    imm.showInputMethodPicker();
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("نمایش فهرست کیبوردها ممکن نشد");
            }
        });
    }

    @PluginMethod
    public void getPlatformInfo(PluginCall call) {
        boolean enabled = false;
        try {
            InputMethodManager imm = (InputMethodManager) getContext().getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) {
                List<InputMethodInfo> list = imm.getEnabledInputMethodList();
                String pkg = getContext().getPackageName();
                for (InputMethodInfo info : list) {
                    if (pkg.equals(info.getPackageName())) {
                        enabled = true;
                        break;
                    }
                }
            }
        } catch (Exception ignored) {}

        JSObject ret = new JSObject();
        ret.put("platform", "android");
        ret.put("keyboardEnabled", enabled);
        ret.put("keyboardSelected", false);
        call.resolve(ret);
    }
}
