package com.aghamorad.virastar;

public final class OfflineFixture {
    public static void main(String[] args) {
        String[] cases={
            "« ك : ي »", "«ي «ك» ي»", "« ناتمام ك : ي",
            "`ك : ي`", "`` ك ` ي ``", "```fa\nك : ي\n```", "~~~\nك : ي\n~~~",
            "```\nك : ي", "`ناتمام ك : ي",
            "https://example.test/كي?q=ك:ي", "HTTP://example.test/ي", "mailto:كي@example.test", "www.example.test/كي",
            "«كي» `ك : ي` https://example.test/كي"
        };
        int n=0;
        for(String span:cases){
            String expected="کی "+span,actual=OfflinePersianNormalizer.normalize("كي "+span);
            if(!expected.equals(actual))throw new AssertionError("case "+n);n++;
        }
        String both="كي «ك : ي» كي";
        if(!"کی «ك : ي» کی".equals(OfflinePersianNormalizer.normalize(both)))throw new AssertionError("prose after quote");n++;
        if(!"🙂 کی".equals(OfflinePersianNormalizer.normalize("🙂 كي")))throw new AssertionError("Unicode");n++;
        String prose = "  hmWWW كي `ك ي` «كي» نمونه ؟\n";
        String want = "  hmWWW کی `ك ي` «كي» نمونه؟\n";
        for (int i=0; i<4; i++) {
            if (!OfflinePersianNormalizer.normalize(prose.repeat(1200)).equals(want.repeat(1200)))
                throw new AssertionError("repeated protected mixed-script keyboard selection");
            n++;
        }
        System.out.println(n+" Java verbatim offline assertions passed");
    }
}
