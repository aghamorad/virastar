package com.aghamorad.virastar;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only modify prose outside verbatim code, quotations, links. */
final class OfflinePersianNormalizer {
    private static final Pattern URL=Pattern.compile("(?i)(?:https?://|mailto:|www\\.)[^\\s<>«»`]+",Pattern.UNICODE_CHARACTER_CLASS);
    private static int run(String s,int start,char ch) {
        int end=start;
        while(end<s.length() && s.charAt(end)==ch) end++;
        return end;
    }
    static String normalize(String s) {
        StringBuilder out=new StringBuilder();
        int i=0,cursor=0,n=s.length();
        Matcher url=URL.matcher(s);
        while(i<n){
            char ch=s.charAt(i);
            int end=i;
            if(ch=='«'){
                int depth=1;end=i+1;
                while(end<n&&depth>0){
                    char c=s.charAt(end++);
                    if(c=='«')depth++;
                    if(c=='»')depth--;
                }
            }else if(ch=='`'||ch=='~'&&run(s,i,ch)-i>=3){
                int openingEnd=run(s,i,ch),count=openingEnd-i;end=openingEnd;
                while(end<n){
                    if(s.charAt(end)==ch){
                        int closing=run(s,end,ch);
                        boolean closes=count>=3?closing-end>=count:closing-end==count;
                        end=closing;
                        if(closes)break;
                    }else end++;
                }
            }else if("hHmMwW".indexOf(ch)>=0&&url.region(i,n).lookingAt())end=url.end();
            if(end>i){
                out.append(normalizeProse(s.substring(cursor,i))).append(s,i,end);
                cursor=end;i=end;
            }else i++;
        }
        return out.append(normalizeProse(s.substring(cursor))).toString();
    }

    private static final class Rule {
        final Pattern pattern;
        final String replacement;
        Rule(String pattern, String replacement) {
            this.pattern = Pattern.compile(pattern);
            this.replacement = replacement;
        }
    }

    // Immutable patterns; matchers belong to this particular text and call.
    private static final Rule[] RULES = {
        new Rule("\\bمی ", "می\u200C"),
        new Rule("\\bنمی ", "نمی\u200C"),
        new Rule(" ها\\b", "\u200Cها"),
        new Rule(" های\\b", "\u200Cهای"),
        new Rule(" تر\\b", "\u200Cتر"),
        new Rule(" ترین\\b", "\u200Cترین"),
        new Rule(" +([،؛:!؟\\.])", "$1"),
        new Rule("([،؛:!؟])([^ \\n])", "$1 $2"),
    };

    private static String normalizeProse(String input) {
        String text = input.replace('ي', 'ی').replace('ك', 'ک').replace("ۀ", "ه‌ی");
        for (Rule rule : RULES) text = rule.pattern.matcher(text).replaceAll(rule.replacement);
        return text;
    }
}
