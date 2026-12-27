package com.aghamorad.virastar;

final class ReviewedSelection<C> {
    final C connection;
    final long epoch;
    final int left, right;
    final String text, before, after;
    ReviewedSelection(C connection,long epoch,int left,int right,String text,String before,String after) {
        this.connection=connection;this.epoch=epoch;this.left=left;this.right=right;
        this.text=text;this.before=before;this.after=after;
    }
    boolean matches(ReviewedSelection<C> other) {
        return other!=null && canUndo(other,text) && right==other.right;
    }
    boolean canUndo(ReviewedSelection<C> other,String replacement) {
        return other!=null && connection==other.connection && epoch==other.epoch && left==other.left
            && other.text.equals(replacement) && before.equals(other.before) && after.equals(other.after);
    }
}
