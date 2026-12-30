package app.acebrowser.mobile;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.hardware.biometrics.*;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.view.*;
import android.view.inputmethod.*;
import android.webkit.*;
import android.widget.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public final class Browser extends Activity {
    private final List<WebView> tabs = new ArrayList<>();
    private final Set<Dialog> panels = new HashSet<>();
    private WebView active;
    private FrameLayout area;
    private EditText address;
    private Button count;
    private LinearLayout root;
    private SharedPreferences prefs;
    private ValueCallback<Uri[]> picker;
    private boolean locked, prompt;
    private int dp(int n) { return Math.round(getResources().getDisplayMetrics().density*n); }
    private void note(String text) { Toast.makeText(this,text,Toast.LENGTH_LONG).show(); }
    private Button button(String title, Runnable action) {
        Button b = new Button(this);
        b.setText(title);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setBackgroundColor(0xff17283e);
        b.setOnClickListener(v -> action.run());
        return b;
    }
    private void show(AlertDialog.Builder builder) {
        Dialog panel = builder.create();
        panels.add(panel);
        panel.setOnDismissListener(d -> panels.remove(panel));
        panel.show();
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("ace", MODE_PRIVATE);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xff17283e);
        root.setOnApplyWindowInsetsListener((v,i) -> {
            android.graphics.Insets b = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
            v.setPadding(b.left,b.top,b.right,b.bottom);
            return i;
        });
        address = new EditText(this);
        address.setSingleLine();
        address.setHint("Adresse ou recherche");
        address.setTextColor(Color.WHITE);
        address.setHintTextColor(0xffc6d3e1);
        address.setSelectAllOnFocus(true);
        address.setImeOptions(EditorInfo.IME_ACTION_GO);
        address.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        address.setOnEditorActionListener((v,id,e) -> {
            String q = v.getText().toString().trim();
            if(q.isEmpty()) return true;
            if(!q.contains("://") && q.contains(".") && !q.contains(" ")) q="https://"+q;
            if(!valid(q)) q="https://search.brave.com/search?q="+Uri.encode(q);
            active.loadUrl(q);
            active.requestFocus();
            getSystemService(InputMethodManager.class).hideSoftInputFromWindow(v.getWindowToken(),0);
            return true;
        });
        root.addView(address,-1,dp(54));
        area = new FrameLayout(this);
        root.addView(area,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout bar = new LinearLayout(this);
        count = button("1",this::tabsMenu);
        Button add = button("+",()->add(null));
        add.setBackgroundColor(0xffdb5038);
        for(Button b : new Button[]{button("‹",this::back),button("›",()->active.goForward()),add,count,button("•••",this::options)})
            bar.addView(b,new LinearLayout.LayoutParams(0,dp(52),1));
        root.addView(bar);
        setContentView(root);
        add(null);
        if(prefs.getBoolean("lock",false)) cover();
    }
    private static boolean valid(String url) {
        if(url==null) return false;
        try {
            java.net.URI uri = java.net.URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null;
        } catch(IllegalArgumentException e) { return false; }
    }
    private void select(WebView view) {
        if(active!=null) active.onPause();
        active = view;
        active.onResume();
        area.removeAllViews();
        area.addView(view);
        address.setText(valid(view.getUrl()) ? view.getUrl() : "");
        count.setText("▣ "+tabs.size());
    }
    private void add(String url) {
        WebView w = new WebView(this);
        WebSettings settings = w.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return r.isForMainFrame() && !valid(r.getUrl().toString());
            }
            @Override public void doUpdateVisitedHistory(WebView v,String url,boolean reload) {
                if(v==active && !address.hasFocus()) address.setText(valid(url)?url:"");
            }
        });
        w.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams p) {
                if(view!=active || picker!=null || locked) return false;
                picker=cb;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),7);
                return true;
            }
        });
        w.setDownloadListener((src,agent,disp,type,len)->{
            if(!valid(src)) { note("Utilise le compagnon dans le navigateur système pour ce fichier.");return; }
            show(new AlertDialog.Builder(this).setMessage("Télécharger depuis "+Uri.parse(src).getHost()+" ?")
                .setNegativeButton("Annuler",null).setPositiveButton("Télécharger",(d,i)->{
                    DownloadManager.Request r=new DownloadManager.Request(Uri.parse(src));
                    r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    getSystemService(DownloadManager.class).enqueue(r);
                }));
        });
        tabs.add(w);
        select(w);
        if(valid(url)) w.loadUrl(url);
        else w.loadData("<meta name='viewport' content='width=device-width'><body style='text-align:center;background:#edf2f8;color:#152942;font:18px sans-serif;padding:18vh 16px'><b style='font-size:64px;color:#e45438'>ACE</b><p style='letter-spacing:5px'>EVERYWHERE</p><p>Saisis une adresse ou une recherche en haut.</p><p>Retrouve tes appareils et lectures dans le menu •••.</p>","text/html; charset=utf-8",null);
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==7 && picker!=null) {
            Uri file = result==RESULT_OK && data!=null ? data.getData():null;
            picker.onReceiveValue(file!=null && "content".equals(file.getScheme()) ? new Uri[]{file}:null);
            picker=null;
        }
    }
    private void tabsMenu(){
        String[] titles = new String[tabs.size()];
        for(int i=0;i<titles.length;i++) titles[i]=Optional.ofNullable(tabs.get(i).getTitle()).orElse("Accueil");
        show(new AlertDialog.Builder(this).setTitle("Onglets").setItems(titles,(d,i)->select(tabs.get(i)))
            .setNegativeButton("Fermer l’onglet actif",(d,i)->{
                WebView old=active;
                tabs.remove(old);
                if(tabs.isEmpty()) add(null);else select(tabs.get(tabs.size()-1));
                old.destroy();
            }));
    }
    private void options() {
        String[] actions={"Actualiser","Continuity · appareils","Envoyer cette page ou vidéo","Configurer le relais",
            "Ajouter aux favoris","Garder le texte hors ligne","Favoris et lectures",
            prefs.getBoolean("lock",false)?"Désactiver le verrou":"Activer le verrou biométrique"};
        show(new AlertDialog.Builder(this).setTitle("ACE Everywhere").setItems(actions,(d,i)->{
            switch(i){
                case 0:active.reload();break;
                case 1:case 2:companion(i==2);break;
                case 3:configure();break;
                case 4:case 5:save(i==5);break;
                case 6:library();break;
                case 7:if(prefs.getBoolean("lock",false)) prefs.edit().putBoolean("lock",false).apply();else unlock(true);break;
            }
        }));
    }
    private void configure(){
        EditText input=new EditText(this);
        input.setText(prefs.getString("relay",""));
        show(new AlertDialog.Builder(this).setTitle("Origine HTTPS du relais de confiance").setView(input)
            .setPositiveButton("Enregistrer",(d,i)->{
                String url=input.getText().toString().trim();
                if(valid(url)&&url.matches("https://[^/?#]+/?")) prefs.edit().putString("relay",url.replaceFirst("/$","")+"/").apply();
                else note("Origine HTTPS invalide.");
            }).setNegativeButton("Annuler",null));
    }
    private void companion(boolean share){
        String relay=prefs.getString("relay","");
        if(!valid(relay)){configure();return;}
        if(!share){add(relay);return;}
        String url=active.getUrl();
        if(!valid(url)){note("Ouvre une page HTTPS.");return;}
        active.evaluateJavascript("Math.floor(document.querySelector('video')?.currentTime || 0)",n->{
            if(locked || !url.equals(active.getUrl())) return;
            String token=Base64.encodeToString(url.getBytes(StandardCharsets.UTF_8),Base64.NO_WRAP);
            add(relay+"#ace="+token+"."+(n.matches("[0-9]+")?n:"0"));
        });
    }
    private void save(boolean offline){
        String url=active.getUrl(), title=active.getTitle();
        if(!valid(url)) return;
        active.evaluateJavascript(offline?"document.body.innerText.slice(0,150000)":"''",res->{
            try {
                if(locked || !url.equals(active.getUrl())) return;
                JSONObject page=new JSONObject().put("url",url).put("title",title).put("text",new JSONTokener(res).nextValue());
                prefs.edit().putString("page-"+UUID.randomUUID(),page.toString()).apply();
                note("Lecture enregistrée.");
            }catch(JSONException e){ note("Enregistrement impossible."); }
        });
    }
    private void library(){
        List<String> keys=new ArrayList<>(),names=new ArrayList<>();
        List<JSONObject> pages=new ArrayList<>();
        for(String k:prefs.getAll().keySet()) if(k.startsWith("page-")) try {
            JSONObject p=new JSONObject(prefs.getString(k,""));
            pages.add(p);keys.add(k);names.add(p.optString("title",p.optString("url")));
        }catch(JSONException ignored){}
        show(new AlertDialog.Builder(this).setTitle(names.isEmpty()?"Aucune lecture":"Favoris et lectures")
            .setItems(names.toArray(new String[0]),(d,i)->{
                JSONObject p=pages.get(i);
                show(new AlertDialog.Builder(this).setTitle(names.get(i)).setMessage(p.optString("text")+"\n"+p.optString("url"))
                    .setPositiveButton("Ouvrir",(x,y)->add(p.optString("url")))
                    .setNegativeButton("Supprimer",(x,y)->prefs.edit().remove(keys.get(i)).apply()));
            }));
    }
    private void cover(){
        locked=true;
        for(Dialog d:new ArrayList<>(panels)) d.dismiss();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        root.setVisibility(View.INVISIBLE);
        active.onPause();
    }
    private void unlock(boolean enable){
        if(prompt)return;
        prompt=true;
        BiometricPrompt b=new BiometricPrompt.Builder(this).setTitle("Déverrouiller ACE")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG|BiometricManager.Authenticators.DEVICE_CREDENTIAL).build();
        b.authenticate(new CancellationSignal(),getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r){
                prompt=false;
                if(enable) prefs.edit().putBoolean("lock",true).apply();
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                locked=false;root.setVisibility(View.VISIBLE);active.onResume();
            }
            @Override public void onAuthenticationError(int error,CharSequence message){
                prompt=false;note(message.toString());if(locked)finish();
            }
        });
    }
    @Override protected void onStop(){ if(prefs.getBoolean("lock",false))cover();super.onStop(); }
    @Override protected void onResume(){super.onResume();if(locked) unlock(false);}
    private void back(){ if(active.canGoBack())active.goBack();else moveTaskToBack(true); }
    @Override public void onBackPressed(){ if(!locked)back(); }
    @Override public void onDestroy(){for(WebView v:tabs)v.destroy();super.onDestroy();}
}
