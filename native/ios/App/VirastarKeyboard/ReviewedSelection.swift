import Foundation

struct Selection {
    let doc: UUID, before: String?, after: String?, text: String
    func same(_ rhs: Selection, expected: String? = nil) -> Bool {
        // Swift String equality normalizes Unicode: compare original UTF-8 bytes here.
        func eq(_ a: String?, _ b: String?) -> Bool {
            switch (a,b) { case let (.some(x),.some(y)): return x.utf8.elementsEqual(y.utf8)
                case (nil,nil): return true; default: return false }
        }
        return doc == rhs.doc && eq(before,rhs.before) && eq(after,rhs.after) && eq(expected ?? text,rhs.text)
    }
}
