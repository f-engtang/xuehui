package com.xuehui.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

/**
 * 学汇 Android 客户端：原生 WebView 壳，加载随 APK 打包的离线前端（assets/www）。
 * - 站内播放：允许无手势自动播放、支持全屏视频（onShowCustomView）
 * - 应用内更新：XueHuiAndroid 桥接 checkUpdate / downloadAndInstall，下载并校验后拉起系统安装器
 */
public class MainActivity extends Activity {
    private static final String TAG = "XueHui";
    private static final String START_URL = "file:///android_asset/www/index.html";
    private static final int MATCH = ViewGroup.LayoutParams.MATCH_PARENT;

    private FrameLayout rootLayout;
    private WebView webView;
    private View customView;
    private FrameLayout fullscreenContainer;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private volatile boolean destroyed = false;
    private volatile boolean downloading = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setBackgroundDrawableResource(R.color.brand_dark);

        rootLayout = new FrameLayout(this);
        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#F5F2EC"));
        rootLayout.addView(webView, new FrameLayout.LayoutParams(MATCH, MATCH));
        setContentView(rootLayout);

        configureWebView(webView);
        webView.setWebViewClient(new XueHuiWebViewClient());
        webView.setWebChromeClient(new XueHuiChromeClient());
        webView.addJavascriptInterface(new Bridge(), "XueHuiAndroid");

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @SuppressWarnings("deprecation")
    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(WebView view) {
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        // 资源全部来自 APK 内的 assets/www，开启本地文件访问以支持相对路径的视频与海报
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(false);
        // 允许自动播放下一讲，无需每次点击
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setUseWideViewPort(false);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        WebView.setWebContentsDebuggingEnabled(true);
    }

    // ---------------------------------------------------------------- 页面导航

    private boolean handleUrl(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if ("file".equals(scheme) || "about".equals(scheme) || "javascript".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)) {
            String path = uri.toString();
            if ("file".equals(scheme) && !path.startsWith("file:///android_asset/")) {
                openExternal(uri);
                return true;
            }
            return false;
        }
        if ("http".equals(scheme) || "https".equals(scheme)) {
            openExternal(uri);
            return true;
        }
        return true;
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "未找到可打开该链接的应用", Toast.LENGTH_SHORT).show();
        }
    }

    private class XueHuiWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return handleUrl(request == null ? null : request.getUrl());
        }

        @SuppressWarnings("deprecation")
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return handleUrl(Uri.parse(url));
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request != null && request.isForMainFrame() && error != null) {
                Toast.makeText(MainActivity.this, "页面加载失败：" + error.getDescription(), Toast.LENGTH_LONG).show();
            }
        }
    }

    // ---------------------------------------------------------------- 全屏视频

    private class XueHuiChromeClient extends WebChromeClient {
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (customView != null) {
                callback.onCustomViewHidden();
                return;
            }
            customView = view;
            customViewCallback = callback;
            fullscreenContainer = new FrameLayout(MainActivity.this);
            fullscreenContainer.setBackgroundColor(Color.BLACK);
            fullscreenContainer.addView(view, new FrameLayout.LayoutParams(MATCH, MATCH, Gravity.CENTER));
            rootLayout.addView(fullscreenContainer, new FrameLayout.LayoutParams(MATCH, MATCH));
            webView.setVisibility(View.GONE);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            applyImmersive(true);
        }

        @Override
        public void onHideCustomView() {
            exitFullscreen();
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage cm) {
            if (cm != null) Log.d(TAG, "[web] " + cm.message() + " @" + cm.lineNumber());
            return true;
        }
    }

    private void exitFullscreen() {
        if (customView == null) return;
        WebChromeClient.CustomViewCallback callback = customViewCallback;
        customView = null;
        customViewCallback = null;
        if (fullscreenContainer != null) {
            rootLayout.removeView(fullscreenContainer);
            fullscreenContainer = null;
        }
        if (webView != null) webView.setVisibility(View.VISIBLE);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        applyImmersive(false);
        if (callback != null) callback.onCustomViewHidden();
    }

    @SuppressWarnings("deprecation")
    private void applyImmersive(boolean on) {
        View decor = getWindow().getDecorView();
        if (on) {
            decor.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        } else {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    // ---------------------------------------------------------------- JS 桥

    private class Bridge {
        @JavascriptInterface
        public String getVersion() {
            return ApkStore.appVersion(MainActivity.this);
        }

        /**
         * 同步检查更新。WebView 的 @JavascriptInterface 方法运行在独立的后台桥接线程上，
         * 因此这里可以直接做网络请求；前端优先使用下面的异步版本。
         */
        @JavascriptInterface
        public String checkUpdate() {
            return UpdateClient.checkForUpdate(getApplicationContext());
        }

        /** 异步检查更新，完成后回调 window.__xuehuiUpdateResult(requestId, json)。 */
        @JavascriptInterface
        public void checkUpdateAsync(final String requestId) {
            final String id = requestId == null ? "" : requestId;
            Thread t = new Thread(new Runnable() {
                @Override
                public void run() {
                    String json = UpdateClient.checkForUpdate(getApplicationContext());
                    final String js = "window.__xuehuiUpdateResult && window.__xuehuiUpdateResult("
                            + JSONObject.quote(id) + "," + JSONObject.quote(json) + ");";
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (!destroyed && webView != null) webView.evaluateJavascript(js, null);
                        }
                    });
                }
            }, "xuehui-update-check");
            t.setDaemon(true);
            t.start();
        }

        @JavascriptInterface
        public void downloadAndInstall(final String url, final String sha256, final String version, final long size) {
            if (downloading) {
                emitEvent(simpleEvent("error", "更新正在进行中，请稍候"));
                return;
            }
            downloading = true;
            Thread t = new Thread(new Runnable() {
                @Override
                public void run() {
                    UpdateClient.downloadAndInstall(
                            getApplicationContext(), url, sha256, version, size, new UpdateClient.Callback() {
                                @Override
                                public void onEvent(JSONObject event) {
                                    emitEvent(event);
                                }

                                @Override
                                public void onFinished() {
                                    downloading = false;
                                }
                            });
                }
            }, "xuehui-update-download");
            t.setDaemon(true);
            t.start();
        }
    }

    private void emitEvent(JSONObject event) {
        final String js = "window.__xuehuiNativeEvent && window.__xuehuiNativeEvent("
                + JSONObject.quote(event.toString()) + ");";
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (!destroyed && webView != null) webView.evaluateJavascript(js, null);
            }
        });
    }

    private static JSONObject simpleEvent(String type, String message) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", type);
            if (message != null) o.put("message", message);
        } catch (Exception ignored) {
            // ignore
        }
        return o;
    }

    // ---------------------------------------------------------------- 生命周期

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (customView != null) {
            exitFullscreen();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        if (webView != null) {
            webView.removeJavascriptInterface("XueHuiAndroid");
            if (fullscreenContainer != null) rootLayout.removeView(fullscreenContainer);
            rootLayout.removeView(webView);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
