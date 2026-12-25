package app.mymoney.tracker;

import android.content.Intent;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** What the page may ask the phone to do: read and write its one data file, and save a file where the person chooses. */
final class Bridge {
    private final MainActivity app;

    Bridge(MainActivity app) { this.app = app; }
    @JavascriptInterface public String load() { return app.read("money.json"); }

    @JavascriptInterface public String loadBackup() { return app.read("money.bak"); }

    /** Writes beside the old file, then swaps, so a crash half way never leaves a broken file. */
    @JavascriptInterface public synchronized void save(String json) {
        File dir = app.getFilesDir(), tmp = new File(dir, "money.tmp"), main = new File(dir, "money.json"), bak = new File(dir, "money.bak");
        try {
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(json.getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
            }
            if (main.exists()) { bak.delete(); main.renameTo(bak); }
            if (!tmp.renameTo(main)) throw new IOException("rename");
        } catch (IOException e) {
            app.runOnUiThread(() -> Toast.makeText(app, "Could not save. Free up some space.", Toast.LENGTH_LONG).show());
        }
    }

    /** Lets the person choose where a backup or spreadsheet goes, such as Downloads or Drive. */
    @JavascriptInterface public void saveFile(String name, String mime, String data) {
        app.runOnUiThread(() -> {
            app.pending = data;
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name);
            try { app.startActivityForResult(i, MainActivity.SAVE); } catch (Exception e) { app.pending = null; app.saved(false); }
        });
    }
}
