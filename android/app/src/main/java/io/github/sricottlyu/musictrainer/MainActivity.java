package io.github.sricottlyu.musictrainer;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 消除冷启动窗口与系统栏背景闪烁
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#0b1120"));

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setBackgroundColor(Color.parseColor("#0b1120"));
            // 关闭 WebView 整页橡皮筋过度滚动，让琴键与吉他指板横向滑动更跟手
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

            WebSettings settings = webView.getSettings();
            // 放行冷启动音频播放限制，确保打开 App 第 1 题即可正常发声
            settings.setMediaPlaybackRequiresUserGesture(false);
        }
    }
}
