package io.github.hossamaldeenhassan.learnhsk;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int REQ_RECORD_AUDIO = 1001;
    private static final int REQ_POST_NOTIFICATIONS = 1002;
    private static final int REQ_FILE_CHOOSER = 1003;

    private WebView webView;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private SpeechRecognizer recognizer;
    private PermissionRequest pendingWebPermission;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.setBackgroundColor(Color.rgb(247, 248, 250));
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);

        webView.addJavascriptInterface(new NativeBridge(), "LearnHSKNative");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
                if ("file".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)) {
                    return false;
                }
                if (!"http".equals(scheme) && !"https".equals(scheme)) {
                    return true;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    Toast.makeText(MainActivity.this, "لا يوجد تطبيق لفتح الرابط", Toast.LENGTH_SHORT).show();
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript(NATIVE_SHIM, null);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean wantsAudio = false;
                    for (String resource : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) wantsAudio = true;
                    }
                    if (!wantsAudio) {
                        request.deny();
                        return;
                    }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                            == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        pendingWebPermission = request;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_RECORD_AUDIO);
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES,
                        new String[]{"application/json", "text/plain", "*/*"});
                try {
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        initTts();
        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl("file:///android_asset/www/index.html");
        }
    }

    private void initTts() {
        tts = new TextToSpeech(this, status -> {
            ttsReady = status == TextToSpeech.SUCCESS;
            if (ttsReady) {
                tts.setLanguage(Locale.SIMPLIFIED_CHINESE);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { ttsEvent(id, "start", ""); }
                    @Override public void onDone(String id) { ttsEvent(id, "end", ""); }
                    @Override public void onError(String id) { ttsEvent(id, "error", "synthesis-failed"); }
                    @Override public void onError(String id, int errorCode) {
                        ttsEvent(id, "error", "synthesis-failed-" + errorCode);
                    }
                });
            }
            runOnUiThread(() -> {
                if (webView != null) webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('voiceschanged'))", null);
            });
        });
    }

    private void ttsEvent(String id, String type, String error) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String js = "window.__learnhskTtsEvent&&window.__learnhskTtsEvent("
                    + JSONObject.quote(id) + "," + JSONObject.quote(type) + ","
                    + JSONObject.quote(error) + ")";
            webView.evaluateJavascript(js, null);
        });
    }

    private void recognitionEvent(String type, String payloadJson) {
        runOnUiThread(() -> {
            if (webView == null) return;
            webView.evaluateJavascript(
                    "window.__learnhskRecognitionEvent&&window.__learnhskRecognitionEvent("
                            + JSONObject.quote(type) + "," + payloadJson + ")", null);
        });
    }

    private String recognitionErrorCode(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "no-speech";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "not-allowed";
            case SpeechRecognizer.ERROR_AUDIO:
                return "audio-capture";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER:
                return "network";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "service-not-allowed";
            default:
                return "unknown";
        }
    }

    private void startNativeRecognition(String lang) {
        runOnUiThread(() -> {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                pendingRecognitionLang = lang;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_RECORD_AUDIO);
                return;
            }
            if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                recognitionEvent("error", "{\"error\":\"service-not-allowed\"}");
                recognitionEvent("end", "{}");
                return;
            }
            stopNativeRecognition();
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) { recognitionEvent("start", "{}"); }
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onError(int error) {
                    recognitionEvent("error", "{\"error\":" + JSONObject.quote(recognitionErrorCode(error)) + "}");
                    recognitionEvent("end", "{}");
                }
                @Override public void onResults(Bundle results) {
                    ArrayList<String> matches = results.getStringArrayList(
                            SpeechRecognizer.RESULTS_RECOGNITION);
                    float[] scores = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
                    JSONArray alternatives = new JSONArray();
                    if (matches != null) {
                        for (int i = 0; i < matches.size(); i++) {
                            JSONObject alt = new JSONObject();
                            try {
                                alt.put("transcript", matches.get(i));
                                alt.put("confidence", scores != null && i < scores.length ? scores[i] : 0);
                            } catch (Exception ignored) {}
                            alternatives.put(alt);
                        }
                    }
                    recognitionEvent("result", "{\"alternatives\":" + alternatives.toString() + "}");
                    recognitionEvent("end", "{}");
                }
                @Override public void onPartialResults(Bundle partialResults) {}
                @Override public void onEvent(int eventType, Bundle params) {}
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,
                    lang == null || lang.isEmpty() ? "zh-CN" : lang);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
            try {
                recognizer.startListening(intent);
            } catch (Exception e) {
                recognitionEvent("error", "{\"error\":\"audio-capture\"}");
                recognitionEvent("end", "{}");
            }
        });
    }

    private String pendingRecognitionLang;

    private void stopNativeRecognition() {
        if (recognizer != null) {
            try { recognizer.stopListening(); } catch (Exception ignored) {}
            try { recognizer.cancel(); } catch (Exception ignored) {}
            try { recognizer.destroy(); } catch (Exception ignored) {}
            recognizer = null;
        }
    }

    private void showNativeNotification(String title, String body) {
        runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_POST_NOTIFICATIONS);
                return;
            }
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;
            String channelId = "learnhsk_reminders";
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel channel = new NotificationChannel(
                        channelId, "تذكير LearnHSK", NotificationManager.IMPORTANCE_DEFAULT);
                manager.createNotificationChannel(channel);
            }
            Intent open = new Intent(this, MainActivity.class);
            android.app.PendingIntent pending = android.app.PendingIntent.getActivity(
                    this, 0, open,
                    android.app.PendingIntent.FLAG_UPDATE_CURRENT
                            | android.app.PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(this, channelId)
                    : new Notification.Builder(this);
            Notification notification = builder
                    .setSmallIcon(R.drawable.ic_launcher)
                    .setContentTitle(title == null || title.isEmpty() ? "LearnHSK" : title)
                    .setContentText(body == null ? "" : body)
                    .setStyle(new Notification.BigTextStyle().bigText(body == null ? "" : body))
                    .setContentIntent(pending)
                    .setAutoCancel(true)
                    .build();
            manager.notify((int) (System.currentTimeMillis() % 100000), notification);
        });
    }

    private String saveDownload(String filename, String text) {
        String safe = filename == null ? "learnhsk-progress.json"
                : filename.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!safe.endsWith(".json")) safe += ".json";
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = getContentResolver().insert(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        out.write(text.getBytes(StandardCharsets.UTF_8));
                    }
                    return "Downloads/" + safe;
                }
            }
            File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dir == null) dir = getFilesDir();
            if (!dir.exists()) dir.mkdirs();
            File file = new File(dir, safe);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            return file.getAbsolutePath();
        } catch (Exception e) {
            return "";
        }
    }

    public class NativeBridge {
        /**
         * Reads a JSON data file packaged in the APK assets.
         * fetch() from file:///android_asset returns a non-ok response in
         * WebView, so bundled LearnHSK data is read through this bridge.
         * Whitelisted to data/*.json only; no arbitrary asset or file access.
         */
        @JavascriptInterface
        public String readAsset(String path) {
            if (path == null || !path.matches("data/[A-Za-z0-9_.-]+\\.json")) return "";
            try (InputStream in = getAssets().open("www/" + path);
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[16384];
                int read;
                while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
                return out.toString(StandardCharsets.UTF_8.name());
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public String voicesJson() {
            JSONArray voices = new JSONArray();
            if (ttsReady && tts != null && tts.getVoices() != null) {
                for (Voice voice : tts.getVoices()) {
                    JSONObject item = new JSONObject();
                    try {
                        item.put("name", voice.getName());
                        item.put("lang", voice.getLocale().toLanguageTag());
                        item.put("default", false);
                        item.put("localService", !voice.isNetworkConnectionRequired());
                    } catch (Exception ignored) {}
                    voices.put(item);
                }
            }
            return voices.toString();
        }

        @JavascriptInterface
        public void speak(String id, String text, String lang, double rate, double pitch,
                          String voiceName) {
            runOnUiThread(() -> {
                if (!ttsReady || tts == null) {
                    ttsEvent(id, "error", "synthesis-unavailable");
                    return;
                }
                Locale locale = lang == null || lang.isEmpty()
                        ? Locale.SIMPLIFIED_CHINESE : Locale.forLanguageTag(lang);
                int languageResult = tts.setLanguage(locale);
                if (languageResult == TextToSpeech.LANG_MISSING_DATA
                        || languageResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                    tts.setLanguage(Locale.SIMPLIFIED_CHINESE);
                }
                if (voiceName != null && !voiceName.isEmpty() && tts.getVoices() != null) {
                    for (Voice voice : tts.getVoices()) {
                        if (voiceName.equals(voice.getName())) {
                            tts.setVoice(voice);
                            break;
                        }
                    }
                }
                tts.setSpeechRate((float) Math.max(0.1, Math.min(3.0, rate)));
                tts.setPitch((float) Math.max(0.1, Math.min(2.0, pitch)));
                Bundle params = new Bundle();
                params.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, id);
                int result = tts.speak(text, TextToSpeech.QUEUE_ADD, params, id);
                if (result == TextToSpeech.ERROR) ttsEvent(id, "error", "synthesis-failed");
            });
        }

        @JavascriptInterface
        public void cancelSpeech() {
            runOnUiThread(() -> {
                if (tts != null) tts.stop();
            });
        }

        @JavascriptInterface
        public void startRecognition(String lang) {
            startNativeRecognition(lang);
        }

        @JavascriptInterface
        public void stopRecognition() {
            runOnUiThread(MainActivity.this::stopNativeRecognition);
        }

        @JavascriptInterface
        public void notify(String title, String body) {
            showNativeNotification(title, body);
        }

        @JavascriptInterface
        public String saveDownload(String filename, String text) {
            return MainActivity.this.saveDownload(filename, text);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        boolean granted = grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (requestCode == REQ_RECORD_AUDIO) {
            if (pendingWebPermission != null) {
                if (granted) {
                    pendingWebPermission.grant(
                            new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } else {
                    pendingWebPermission.deny();
                }
                pendingWebPermission = null;
            }
            if (pendingRecognitionLang != null) {
                String lang = pendingRecognitionLang;
                pendingRecognitionLang = null;
                if (granted) {
                    startNativeRecognition(lang);
                } else {
                    recognitionEvent("error", "{\"error\":\"not-allowed\"}");
                    recognitionEvent("end", "{}");
                }
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        stopNativeRecognition();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        if (webView != null) webView.destroy();
        super.onDestroy();
    }

    private static final String NATIVE_SHIM =
            "(function(){"
            + "if(window.__learnhskNativeShim)return;window.__learnhskNativeShim=true;"
            + "var utterances={};var seq=0;"
            + "function Voice(v){this.name=v.name;this.lang=v.lang;this.default=!!v.default;this.localService=!!v.localService;this.voiceURI=v.name;}"
            + "window.SpeechSynthesisVoice=Voice;"
            + "function Utterance(text){this.text=text||'';this.lang='';this.rate=1;this.pitch=1;this.volume=1;this.voice=null;this.onstart=null;this.onend=null;this.onerror=null;}"
            + "window.SpeechSynthesisUtterance=Utterance;"
            + "window.__learnhskTtsEvent=function(id,type,error){var u=utterances[id];if(!u)return;"
            + "if(type==='start'&&u.onstart)u.onstart({});"
            + "if(type==='end'){delete utterances[id];if(u.onend)u.onend({});}"
            + "if(type==='error'){delete utterances[id];if(u.onerror)u.onerror({error:error||'synthesis-failed'});}};"
            + "var listeners={};"
            + "window.speechSynthesis={speaking:false,pending:false,paused:false,"
            + "getVoices:function(){try{return JSON.parse(LearnHSKNative.voicesJson()).map(function(v){return new Voice(v);});}catch(e){return[];}},"
            + "speak:function(u){var id='u'+(++seq);utterances[id]=u;this.speaking=true;"
            + "LearnHSKNative.speak(id,String(u.text||''),String(u.lang||'zh-CN'),Number(u.rate||1),Number(u.pitch||1),u.voice?String(u.voice.name||''):'' );},"
            + "cancel:function(){utterances={};this.speaking=false;LearnHSKNative.cancelSpeech();},"
            + "pause:function(){},resume:function(){},"
            + "addEventListener:function(name,fn){(listeners[name]=listeners[name]||[]).push(fn);},"
            + "removeEventListener:function(name,fn){if(listeners[name])listeners[name]=listeners[name].filter(function(x){return x!==fn;});}};"
            + "var activeRecognition=null;"
            + "function Recognition(){this.lang='zh-CN';this.interimResults=false;this.maxAlternatives=1;this.continuous=false;this.onresult=null;this.onerror=null;this.onend=null;this.onstart=null;}"
            + "Recognition.prototype.start=function(){activeRecognition=this;LearnHSKNative.startRecognition(String(this.lang||'zh-CN'));};"
            + "Recognition.prototype.stop=function(){LearnHSKNative.stopRecognition();};"
            + "Recognition.prototype.abort=function(){LearnHSKNative.stopRecognition();};"
            + "window.SpeechRecognition=Recognition;window.webkitSpeechRecognition=Recognition;"
            + "window.__learnhskRecognitionEvent=function(type,payload){var r=activeRecognition;if(!r)return;"
            + "if(type==='start'&&r.onstart)r.onstart({});"
            + "if(type==='result'&&r.onresult){var alts=(payload&&payload.alternatives)||[];if(!alts.length)alts=[{transcript:'',confidence:0}];"
            + "var result=alts.slice();result.isFinal=true;r.onresult({results:[result],resultIndex:0});}"
            + "if(type==='error'&&r.onerror)r.onerror({error:(payload&&payload.error)||'unknown'});"
            + "if(type==='end'){var cb=r.onend;activeRecognition=null;if(cb)cb({});}};"
            + "function NativeNotification(title,options){LearnHSKNative.notify(String(title||'LearnHSK'),String((options&&options.body)||''));}"
            + "NativeNotification.permission='granted';"
            + "NativeNotification.requestPermission=function(cb){var p=Promise.resolve('granted');if(cb)p.then(cb);return p;};"
            + "window.Notification=NativeNotification;"
            + "var blobStore={};var oldCreate=URL.createObjectURL.bind(URL);"
            + "URL.createObjectURL=function(blob){var url=oldCreate(blob);blobStore[url]=blob;return url;};"
            + "document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[download]'):null;"
            + "if(!a||!blobStore[a.href])return;e.preventDefault();var blob=blobStore[a.href];var name=a.download||'learnhsk-progress.json';"
            + "blob.text().then(function(text){var saved=LearnHSKNative.saveDownload(name,text);"
            + "if(window.showToast)showToast(saved?('حُفظت النسخة في '+saved):'تعذر حفظ النسخة');});},true);"
            + "})();";
}
