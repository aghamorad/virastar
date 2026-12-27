import Foundation
import Darwin

// Only invented text and the pure native normalizer. No storage, network, or UI.
@main struct LeanProbe {
    static func cpu() -> Double {
        var r = rusage()
        precondition(getrusage(RUSAGE_SELF, &r) == 0)
        return Double(r.ru_utime.tv_sec + r.ru_stime.tv_sec) +
            Double(r.ru_utime.tv_usec + r.ru_stime.tv_usec) / 1e6
    }
    static func memory() -> (current: Double, peak: Double) {
        var r = rusage_info_v4()
        let ok = withUnsafeMutablePointer(to: &r) {
            $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) {
                proc_pid_rusage(getpid(), RUSAGE_INFO_V4, $0)
            }
        }
        precondition(ok == 0)
        return (Double(r.ri_phys_footprint) / 1048576, Double(r.ri_lifetime_max_phys_footprint) / 1048576)
    }
    static func main() {
        let span = "«كتاب ١٢... «يِ»» `مي ١...` https://example.test/مي?x=١٢"
        let original = "🧑🏽‍💻 می کنم ... كِتاب ١٢؛ café " + span + "\n"
        let wanted = "🧑🏽‍💻 می‌کنم… کِتاب ۱۲؛ café " + span + "\n"
        let n = 400
        let text = String(repeating: original, count: n)
        let expect = String(repeating: wanted, count: n)
        for cycle in 1...4 {
            let footprint = memory().current, t = DispatchTime.now().uptimeNanoseconds, c = cpu()
            autoreleasepool {
                for _ in 0..<3 {
                    let result = PersianNormalizer.normalize(text)
                    precondition(result.utf8.elementsEqual(expect.utf8), "Normalization or literal bytes changed")
                }
            }
            print(String(format: "cycle=%d rows=%d bytes=%d x3 wall_ms=%.2f cpu_ms=%.2f phys_before=%.2f after=%.2f peak=%.2f", cycle,n,text.utf8.count,Double(DispatchTime.now().uptimeNanoseconds-t)/1e6,(cpu()-c)*1000,footprint,memory().current,memory().peak))
        }
        let t = DispatchTime.now().uptimeNanoseconds, c = cpu()
        Thread.sleep(forTimeInterval: 5.1)
        let seconds = Double(DispatchTime.now().uptimeNanoseconds-t)/1e9
        print(String(format:"quiescent pure edit harness observed_s=%.3f CPU_pct=%.4f physical_MiB=%.2f peak_MiB=%.2f",seconds,100*(cpu()-c)/seconds,memory().current,memory().peak))
    }
}
