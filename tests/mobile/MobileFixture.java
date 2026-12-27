package com.aghamorad.virastar;
import java.net.URI;
public final class MobileFixture {
 static int n=0;static void yes(boolean value){if(!value)throw new AssertionError("case "+(n+1));n++;}
 static void invalid(Runnable r){boolean bad=false;try{r.run();}catch(IllegalArgumentException e){bad=true;}yes(bad);}
 public static void main(String[] args){
  String prefix=MobileReleasePolicy.PREFIX, apk=prefix+"2.0.3/virastar.apk", sums=prefix+"2.0.3/SHA256SUMS.txt";
  yes(MobileReleasePolicy.version(apk,sums,"virastar.apk").equals("2.0.3"));
  invalid(()->MobileReleasePolicy.version(apk,"","virastar.apk"));invalid(()->MobileReleasePolicy.version(apk,sums.replace("2.0.3","2.0.2"),"virastar.apk"));
  invalid(()->MobileReleasePolicy.version(apk,sums,"debug.apk"));
  invalid(()->MobileReleasePolicy.version(apk+"?floating=yes",sums,"virastar.apk"));
  yes(!MobileReleasePolicy.newer("2.0.3","2.0.3"));yes(!MobileReleasePolicy.newer("2.0.3","2.1.0"));yes(MobileReleasePolicy.newer("2.10.0","2.9.9"));
  yes(MobileReleasePolicy.trustedRedirect(URI.create("https://release-assets.githubusercontent.com/download?sig=example")));
  yes(!MobileReleasePolicy.trustedRedirect(URI.create("https://example.test/download")));
  String line="a".repeat(64)+"  virastar.apk";yes(MobileReleasePolicy.checksum(line).equals("a".repeat(64)));
  invalid(()->MobileReleasePolicy.checksum(line+"\n"+line));invalid(()->MobileReleasePolicy.checksum(line.replace("virastar.apk","old/virastar.apk")));
  Object doc=new Object();
  var s=new ReviewedSelection<>(doc,1,1,2,"آ","x","y");yes(s.matches(s));
  yes(!s.matches(new ReviewedSelection<>(new Object(),1,1,2,"آ","x","y")));
  yes(!s.matches(new ReviewedSelection<>(doc,2,1,2,"آ","x","y")));
  yes(!s.matches(new ReviewedSelection<>(doc,1,4,5,"آ","x","y")));
  yes(!s.matches(new ReviewedSelection<>(doc,1,1,2,"ب","x","y")));
  yes(!s.matches(new ReviewedSelection<>(doc,1,1,2,"آ","q","y")));
  yes(s.canUndo(new ReviewedSelection<>(doc,1,1,4,"تست","x","y"),"تست"));
  System.out.println(n+" Java release/selection fixture assertions passed");
 }
}
