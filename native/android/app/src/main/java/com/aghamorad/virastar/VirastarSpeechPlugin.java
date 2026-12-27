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
    private final java.util.concurrent.atomic.AtomicLong generation=new java.util.concurrent.atomic.AtomicLong();
    private volatile PluginCall pendingPermission;
    private void invalidate(){
        generation.incrementAndGet();
        PluginCall previous=pendingPermission;pendingPermission=null;if(previous!=null)previous.reject("درخواست گفتار متوقف شد.");
        teardownOnMain();
    }
    @Override protected void handleOnStop(){super.handleOnStop();getBridge().executeOnMainThread(this::invalidate);}
    @Override protected void handleOnDestroy(){super.handleOnDestroy();getBridge().executeOnMainThread(this::invalidate);}


    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("supported", SpeechRecognizer.isRecognitionAvailable(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        getBridge().executeOnMainThread(()->{
        invalidate();
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject("سرویس تشخیص گفتار روی این دستگاه فعال نیست");
            return;
        }
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            pendingPermission=call;
            requestPermissionForAlias("recordAudio", call, "permissionCallback");
            return;
        }
        beginListening(call,generation.get());
        });
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        getBridge().executeOnMainThread(()->{
        if(call!=pendingPermission)return;
        pendingPermission=null;
        if (getPermissionState("recordAudio") == PermissionState.GRANTED) {
            beginListening(call,generation.get());
        } else {
            call.reject("دسترسی به میکروفون داده نشد");
        }
        });
    }

    private void beginListening(final PluginCall call,final long sessionGeneration) {
        final String locale = call.getString("locale", "fa-IR");
        getBridge().executeOnMainThread(() -> {
            if(sessionGeneration!=generation.get()){call.reject("درخواست گفتار متوقف شد.");return;}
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
                        if(sessionGeneration!=generation.get()||recognizer!=speechRecognizer)return;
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
                        if(sessionGeneration!=generation.get()||recognizer!=speechRecognizer)return;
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
                        if(sessionGeneration!=generation.get()||recognizer!=speechRecognizer)return;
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
                invalidate();call.reject("شروع تشخیص گفتار ناموفق بود");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            invalidate();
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
