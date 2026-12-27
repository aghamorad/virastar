import Capacitor
import AVFoundation
import Speech
import UIKit

// Native Persian dictation plugin for iOS (Capacitor 8).
// Conforms to CAPBridgedPlugin and checks both Microphone + Speech permissions.

@objc(VirastarSpeech)
public class VirastarSpeech: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VirastarSpeech"
    public let jsName = "VirastarSpeech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isSupported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var recognizer: SFSpeechRecognizer?
    private var audioEngine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?

    // All session state and permission continuations are serialized on main.
    private var generation=0
    private var pending:CAPPluginCall?
    private var ownsAudioSession=false
    private var tapInstalled=false
    private var background:NSObjectProtocol?
    public override func load() {
        background=NotificationCenter.default.addObserver(forName:UIApplication.didEnterBackgroundNotification,
            object:nil,queue:.main){[weak self] _ in self?.invalidate()}
    }
    deinit {if let background=background{NotificationCenter.default.removeObserver(background)}}

    private func invalidate(){
        generation += 1
        pending?.reject("درخواست گفتار متوقف شد.");pending=nil
        stopSession()
    }
    @objc public func isSupported(_ call:CAPPluginCall){
        let r=SFSpeechRecognizer(locale:Locale(identifier:call.getString("locale") ?? "fa-IR"));call.resolve(["supported":r?.isAvailable ?? false])
    }
    @objc public func start(_ call:CAPPluginCall){
        DispatchQueue.main.async {
            self.invalidate();let g=self.generation
            guard let rec=SFSpeechRecognizer(locale:Locale(identifier:call.getString("locale") ?? "fa-IR")),rec.isAvailable else {
                call.reject("تشخیص گفتار در دسترس نیست.");return
            }
            self.pending=call;self.recognizer=rec;rec.queue = .main
            AVAudioSession.sharedInstance().requestRecordPermission {mic in DispatchQueue.main.async {
                guard self.generation==g else{return}
                guard mic else{self.pending=nil;call.reject("دسترسی به میکروفون داده نشد.");return}
                SFSpeechRecognizer.requestAuthorization {status in DispatchQueue.main.async {
                    guard self.generation==g else{return}
                    self.pending=nil
                    guard status == .authorized,rec.isAvailable else{call.reject("تشخیص گفتار مجاز یا در دسترس نیست.");return}
                    do{try self.startSession(rec,g);call.resolve()}
                    catch{self.invalidate();call.reject("شروع دیکته ناموفق بود.")}
                }}
            }}
        }
    }
    @objc public func stop(_ call:CAPPluginCall){
        DispatchQueue.main.async {self.invalidate();self.notifyListeners("end",data:["error":""]);call.resolve()}
    }
    private func startSession(_ rec:SFSpeechRecognizer,_ g:Int)throws{
        let session=AVAudioSession.sharedInstance()
        try session.setCategory(.record,mode:.measurement)
        try session.setActive(true);ownsAudioSession=true
        let request=SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults=true;request.taskHint = .dictation;self.request=request
        let engine=AVAudioEngine();self.audioEngine=engine
        let node=engine.inputNode, fmt=node.outputFormat(forBus:0)
        guard fmt.channelCount>0,fmt.sampleRate>0 else{throw NSError(domain:"VirastarAudio",code:1)}
        node.installTap(onBus:0,bufferSize:1024,format:fmt){buffer,_ in request.append(buffer)}
        tapInstalled=true;engine.prepare();try engine.start()
        task=rec.recognitionTask(with:request){[weak self] result,error in DispatchQueue.main.async {
            guard let self=self,self.generation==g else{return}
            if let result=result{self.notifyListeners("partialResult",data:["transcript":result.bestTranscription.formattedString,"isFinal":result.isFinal])}
            if error != nil || result?.isFinal==true {self.invalidate();self.notifyListeners("end",data:["error":error == nil ? "" : "گفتار متوقف شد."])}
        }}
    }
    private func stopSession(){
        if tapInstalled {audioEngine?.inputNode.removeTap(onBus:0);tapInstalled=false}
        audioEngine?.stop();audioEngine=nil;request?.endAudio();request=nil;task?.cancel();task=nil;recognizer=nil
        if ownsAudioSession{try? AVAudioSession.sharedInstance().setActive(false,options:.notifyOthersOnDeactivation);ownsAudioSession=false}
    }
}
