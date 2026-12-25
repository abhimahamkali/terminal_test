package app.mymoney.tracker;

import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

/** Opens the phone's file picker when the page asks for a statement or a backup. */
final class Picker extends WebChromeClient {
    private final MainActivity app;

    Picker(MainActivity app) { this.app = app; }

    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (app.picking != null) app.picking.onReceiveValue(null);
        app.picking = cb;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { app.startActivityForResult(i, MainActivity.PICK); } catch (Exception e) { app.picking = null; return false; }
        return true;
    }
}
