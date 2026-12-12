package com.aghamorad.virastar;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VirastarSpeechPlugin.class);
        registerPlugin(VirastarBridgePlugin.class);
        registerPlugin(VirastarUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
