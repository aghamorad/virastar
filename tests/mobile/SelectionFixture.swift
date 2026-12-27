import Foundation
@main struct MobileFixture {
 static func main(){
    let doc=UUID()
    func sample(_ d:UUID,_ before:String?="چپ",_ after:String?="راست",_ text:String="نوشته")->Selection{
        Selection(doc:d,before:before,after:after,text:text)
    }
    let a=sample(doc)
    precondition(a.same(a));precondition(!a.same(sample(UUID())))
    precondition(!a.same(sample(doc,nil)));precondition(!a.same(sample(doc,"چپ",nil)))
    precondition(!a.same(sample(doc,"چپ","راست","دیگر")))
    precondition(a.same(sample(doc,"چپ","راست","اصلاح"),expected:"اصلاح"))
    precondition(!sample(doc,nil,nil,"é").same(sample(doc,nil,nil,"e\u{301}")))
    print("7 Swift source ownership assertions passed")
 }
}
