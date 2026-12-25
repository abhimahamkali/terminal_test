package app.mymoney.tracker;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Shows the bundled page and keeps its data in one private file. Nothing here uses the network. */
public class MainActivity extends Activity {
    static final String ASSETS = "file:///android_asset/";
    static final int PICK = 1, SAVE = 2;
    private WebView web;
    ValueCallback<Uri[]> picking;
    String pending;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF07090D);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccessFromFileURLs(true);   // only the bundled page ever loads, and it reads its own fonts and scripts
        s.setBlockNetworkLoads(true);
        web.addJavascriptInterface(new Bridge(this), "Android");
        web.setWebViewClient(new Stay());
        web.setWebChromeClient(new Picker(this));
        setContentView(web);
        web.loadUrl(ASSETS + "index.html");
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK) {
            if (picking != null) picking.onReceiveValue(uri == null ? null : new Uri[] { uri });
            picking = null;
        } else if (request == SAVE) {
            boolean ok = false;
            if (uri != null && pending != null) {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    out.write(pending.getBytes(StandardCharsets.UTF_8));
                    ok = true;
                } catch (Exception e) { ok = false; }
            }
            pending = null;
            saved(ok);
        }
    }

    void saved(boolean ok) { web.evaluateJavascript("self.MoneyLocal&&MoneyLocal.saved(" + ok + ")", null); }

    @Override protected void onPause() {
        web.evaluateJavascript("self.MoneyLocal&&MoneyLocal.flush()", null);
        super.onPause();
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("(self.onBack&&self.onBack())===true", v -> { if (!"true".equals(v)) finish(); });
    }

    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    String read(String name) {
        File f = new File(getFilesDir(), name);
        if (!f.exists()) return "";
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) { throw new RuntimeException(e); }
    }
}
