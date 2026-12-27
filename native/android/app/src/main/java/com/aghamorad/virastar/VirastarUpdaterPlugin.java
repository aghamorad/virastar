package com.aghamorad.virastar;

import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name="VirastarUpdater")
public class VirastarUpdaterPlugin extends Plugin {
    private static final AtomicBoolean ACTIVE=new AtomicBoolean();
    @PluginMethod public void downloadAndInstall(PluginCall call) {
        final String apk=call.getString("apkUrl",""), sums=call.getString("checksumsUrl","");
        final String version;
        try { version=MobileReleasePolicy.version(apk,sums,call.getString("assetName","virastar.apk")); }
        catch(Exception e){call.reject("نشانی انتشار یا فایل بررسی امنیتی معتبر نیست.");return;}
        if(!ACTIVE.compareAndSet(false,true)){call.reject("یک به‌روزرسانی در حال اجراست.");return;}
        new Thread(()->{
            File staged=null;
            boolean handedOff=false;
            try {
                PackageManager pm=getContext().getPackageManager();
                String pkg=getContext().getPackageName();
                // Exact signer equality is deliberately conservative, including after a signing-key rotation.
                PackageInfo installed=pm.getPackageInfo(pkg,PackageManager.GET_SIGNATURES);
                if ((getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE)!=0
                    || !MobileReleasePolicy.newer(version,installed.versionName))throw new IOException("Not an update");
                if(Build.VERSION.SDK_INT>=26 && !pm.canRequestPackageInstalls()){
                    getContext().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+pkg)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                    JSObject res=new JSObject();res.put("ok",false);res.put("needsPermission",true);res.put("message","پس از دادن اجازهٔ نصب، دوباره به‌روزرسانی را بزنید.");call.resolve(res);return;
                }
                ByteArrayOutputStream text=new ByteArrayOutputStream();
                fetch(sums,text,128<<10);
                String expected=MobileReleasePolicy.checksum(text.toString("UTF-8"));
                File dir=new File(getContext().getCacheDir(),"updates");
                if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException("Storage unavailable");
                // Each installer gets its own URI; never replace the bytes of a previously granted URI.
                File[] old=dir.listFiles((d,n)->n.startsWith("reviewed-")&&n.endsWith(".apk"));
                if(old!=null)for(File f:old)if(f.lastModified()<System.currentTimeMillis()-7L*86400000L)f.delete();
                staged=File.createTempFile("reviewed-",".apk",dir);
                MessageDigest md=MessageDigest.getInstance("SHA-256");
                try(OutputStream out=new java.security.DigestOutputStream(new FileOutputStream(staged),md)){fetch(apk,out,256L<<20);}
                StringBuilder hash=new StringBuilder();for(byte b:md.digest())hash.append(String.format(Locale.ROOT,"%02x",b));
                if(!expected.equalsIgnoreCase(hash.toString()))throw new IOException("Digest mismatch");
                PackageInfo update=pm.getPackageArchiveInfo(staged.getPath(),PackageManager.GET_SIGNATURES);
                if(update==null||update.applicationInfo==null||(update.applicationInfo.flags&ApplicationInfo.FLAG_DEBUGGABLE)!=0
                    ||!pkg.equals(update.packageName)||!version.equals(update.versionName)||code(update)<=code(installed)
                    ||!sameSigners(installed.signatures,update.signatures))throw new IOException("Unexpected package");
                Uri uri=FileProvider.getUriForFile(getContext(),pkg+".fileprovider",staged);
                getContext().startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK));
                handedOff=true;
                JSObject res=new JSObject();res.put("ok",true);res.put("message","پنجرهٔ نصب باز شد؛ برای تکمیل به‌روزرسانی، نصب را تأیید کنید.");call.resolve(res);
            } catch(Exception e){call.reject("دریافت یا بررسی نسخهٔ جدید ناموفق بود؛ نسخهٔ فعلی تغییری نکرد.");}
            finally{if(!handedOff&&staged!=null)staged.delete();ACTIVE.set(false);}
        },"Virastar-update").start();
    }
    private static long code(PackageInfo i){return Build.VERSION.SDK_INT>=28?i.getLongVersionCode():i.versionCode;}
    private static boolean sameSigners(Signature[] a,Signature[] b){return a!=null&&b!=null&&a.length!=0&&a.length==b.length
        &&new HashSet<>(Arrays.asList(a)).equals(new HashSet<>(Arrays.asList(b)));}
    private static void fetch(String address,OutputStream out,long max) throws Exception {
        URI uri=new URI(address);
        long deadline=android.os.SystemClock.elapsedRealtime()+120000;
        for(int hop=0;hop<=4;hop++){
            HttpURLConnection c=(HttpURLConnection)uri.toURL().openConnection();
            try{
                c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(15000);
                c.setRequestProperty("Accept-Encoding","identity");
                int status=c.getResponseCode();
                if(status==301||status==302||status==303||status==307||status==308){
                    String location=c.getHeaderField("Location");if(location==null)throw new IOException("No redirect");
                    uri=uri.resolve(location);if(!MobileReleasePolicy.trustedRedirect(uri))throw new IOException("Unexpected redirect");continue;
                }
                if(status!=200||c.getContentLengthLong()>max)throw new IOException("Invalid response");
                try(InputStream in=c.getInputStream()){
                    long total=0;byte[] buf=new byte[32768];int n;
                    while((n=in.read(buf))!=-1){total+=n;if(total>max||android.os.SystemClock.elapsedRealtime()>deadline)throw new IOException("Transfer limit");
                        out.write(buf,0,n);}
                    if(total==0||(c.getContentLengthLong()>=0&&total!=c.getContentLengthLong()))throw new IOException("Incomplete response");
                }
                return;
            }finally{c.disconnect();}
        }
        throw new IOException("Redirect limit");
    }
}
