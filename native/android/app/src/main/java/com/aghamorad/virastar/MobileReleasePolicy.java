package com.aghamorad.virastar;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Pure validation for immutable official release assets. All failures are fail-closed. */
final class MobileReleasePolicy {
    static final String PREFIX = "https://github.com/aghamorad/virastar/releases/download/v";
    static final Pattern APK = Pattern.compile(Pattern.quote(PREFIX) + "((?:0|[1-9][0-9]{0,8})(?:\\.(?:0|[1-9][0-9]{0,8})){2})/virastar\\.apk");
    static final Pattern SUM = Pattern.compile("([A-Fa-f0-9]{64})[ \\t]+\\*?virastar\\.apk");
    static String version(String apk, String sums, String name) {
        Matcher m = APK.matcher(apk == null ? "" : apk);
        if (!"virastar.apk".equals(name) || !m.matches() || !(PREFIX + m.group(1) + "/SHA256SUMS.txt").equals(sums))
            throw new IllegalArgumentException("Unrecognized release assets");
        return m.group(1);
    }
    static boolean newer(String version,String installed) {
        if (installed == null || !installed.matches("[0-9]{1,9}(\\.[0-9]{1,9}){2}")) return false;
        String[] a=version.split("\\."),b=installed.split("\\.");
        for(int i=0;i<3;i++){int cmp=Integer.compare(Integer.parseInt(a[i]),Integer.parseInt(b[i])); if(cmp!=0)return cmp>0;}
        return false;
    }
    static boolean trustedRedirect(URI u) {
        return "https".equals(u.getScheme()) && u.getUserInfo()==null && u.getPort()==-1 && u.getFragment()==null
            && ("release-assets.githubusercontent.com".equals(u.getHost()) || "objects.githubusercontent.com".equals(u.getHost()));
    }
    static String checksum(String text) {
        String found=null;
        for(String line:text.split("\\r?\\n")) {
            Matcher m=SUM.matcher(line);
            if(m.matches()) {if(found!=null)throw new IllegalArgumentException("Duplicate APK digest"); found=m.group(1);}
        }
        if(found==null)throw new IllegalArgumentException("Missing APK digest");
        return found;
    }
}
