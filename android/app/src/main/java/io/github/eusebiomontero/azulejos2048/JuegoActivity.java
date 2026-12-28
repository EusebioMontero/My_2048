package io.github.eusebiomontero.azulejos2048;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Map;

/** Muestra el juego, que va dentro de la app en assets/juego. */
public class JuegoActivity extends Activity {
    // Dominio reservado por Google para contenido local. Cambiarlo borraría las partidas guardadas.
    private static final String HOST = "appassets.androidplatform.net";
    private static final Map<String, String> TIPOS = Map.of(
            "html", "text/html", "js", "text/javascript", "json", "application/json",
            "woff2", "font/woff2", "png", "image/png", "txt", "text/plain");

    private WebView web;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.fondo));
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        WebSettings ajustes = web.getSettings();
        ajustes.setJavaScriptEnabled(true);
        ajustes.setDomStorageEnabled(true);          // partidas, récords y monedas
        ajustes.setAllowFileAccess(false);
        ajustes.setTextZoom(100);                    // la pantalla está medida para el tamaño de letra normal
        web.setWebViewClient(new Local());

        FrameLayout marco = new FrameLayout(this);
        marco.addView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            // Desde Android 15 la app ocupa toda la pantalla: deja libres las barras y la cámara.
            marco.setOnApplyWindowInsetsListener((v, i) -> {
                Insets m = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(m.left, m.top, m.right, m.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(marco);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /** Atrás cierra la ventana abierta del juego; si no hay ninguna, sale. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript(
                "(()=>{const d=document.querySelector('dialog[open]');d?.close();return !!d})()",
                cerrada -> { if (!"true".equals(cerrada)) finish(); });
    }

    private class Local extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest peticion) {
            Uri uri = peticion.getUrl();
            String ruta = uri.getPath();
            if (HOST.equals(uri.getHost()) && ruta != null) {
                String tipo = TIPOS.get(ruta.substring(ruta.lastIndexOf('.') + 1));
                try {
                    if (tipo != null) return new WebResourceResponse(tipo, "utf-8", getAssets().open("juego" + ruta));
                } catch (IOException noExiste) {
                    // responde 404 abajo
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Map.of(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest peticion) {
            if (peticion.hasGesture() && "play.google.com".equals(peticion.getUrl().getHost())) abreFicha(peticion.getUrl());
            return true;                             // el juego nunca sale de su página
        }

        /** Abre la ficha del juego en Google Play o, si no está instalado, en el navegador. */
        private void abreFicha(Uri web) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + getPackageName())));
            } catch (ActivityNotFoundException sinPlay) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, web));
                } catch (ActivityNotFoundException sinNavegador) {
                    // no hay con qué abrirla
                }
            }
        }
    }
}
