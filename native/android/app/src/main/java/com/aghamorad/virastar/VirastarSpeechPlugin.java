package com.aghamorad.virastar;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.List;

// Native Persian dictation plugin for Android.
// All SpeechRecognizer calls are dispatched on the Android main UI thread
// and permission checks use the Capacitor alias "recordAudio".

@CapacitorPlugin(
    name = "VirastarSpeech",
    permissions = {
        @Permission(alias = "recordAudio", strings = {Manifest.permission.RECORD_AUDIO})
    }
)
public class VirastarSpeechPlugin extends Plugin {
    private SpeechRecognizer speechRecognizer;

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("supported", SpeechRecognizer.isRecognitionAvailable(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject("سرویس تشخیص گفتار روی این دستگاه فعال نیست");
            return;
        }
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("recordAudio", call, "permissionCallback");
            return;
        }
        beginListening(call);
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        if (getPermissionState("recordAudio") == PermissionState.GRANTED) {
            beginListening(call);
        } else {
            call.reject("دسترسی به میکروفون داده نشد");
        }
    }

    private void beginListening(final PluginCall call) {
        final String locale = call.getString("locale", "fa-IR");
        getBridge().executeOnMainThread(() -> {
            teardownOnMain();
            try {
                final SpeechRecognizer recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                speechRecognizer = recognizer;
                recognizer.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {}
                    @Override public void onBeginningOfSpeech() {}
                    @Override public void onRmsChanged(float rmsdB) {}
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() {}

                    @Override
                    public void onError(int error) {
                        String msg = error == SpeechRecognizer.ERROR_NO_MATCH
                                || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
                                ? "صدایی شنیده نشد؛ دوباره امتحان کنید."
                                : (error == SpeechRecognizer.ERROR_NETWORK
                                    || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT
                                    ? "اتصال به سرویس تشخیص گفتار برقرار نشد."
                                    : "");
                        notifyListeners("end", new JSObject().put("error", msg));
                        teardownOnMain();
                    }

                    @Override
                    public void onResults(Bundle results) {
                        List<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        String text = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                        if (!text.isEmpty()) {
                            notifyListeners("partialResult", new JSObject().put("transcript", text).put("isFinal", true));
                        }
                        notifyListeners("end", new JSObject().put("error", ""));
                        teardownOnMain();
                    }

                    @Override
                    public void onPartialResults(Bundle partialResults) {
                        List<String> matches = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        String text = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                        if (!text.isEmpty()) {
                            notifyListeners("partialResult", new JSObject().put("transcript", text).put("isFinal", false));
                        }
                    }

                    @Override public void onEvent(int eventType, Bundle params) {}
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, locale);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                recognizer.startListening(intent);
                call.resolve();
            } catch (Exception e) {
                call.reject("شروع تشخیص گفتار ناموفق بود");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (speechRecognizer != null) {
                try {
                    speechRecognizer.stopListening();
                } catch (Exception ignored) {}
            }
            teardownOnMain();
            notifyListeners("end", new JSObject().put("error", ""));
            call.resolve();
        });
    }

    private void teardownOnMain() {
        if (speechRecognizer != null) {
            try {
                speechRecognizer.destroy();
            } catch (Exception ignored) {}
            speechRecognizer = null;
        }
    }
}
