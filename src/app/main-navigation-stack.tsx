import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Scanning } from "../bluetooth/";
import ConnectedStack from "./connected-stack";
import ByteTrackDemo from "./byte-track-demo";
import GuideFollowing from "./guide-following";

export type MainStackParamList = {
  scanning: undefined;
  connected: undefined;
  byteTrackDemo: undefined;
  guideFollowing: undefined;
};

export default function MainNavigationStack() {
  const navigate = createNativeStackNavigator<MainStackParamList>();

  return (
    <navigate.Navigator>
      <navigate.Screen name="scanning" component={Scanning} />
      <navigate.Screen name="connected" component={ConnectedStack} />
      <navigate.Screen
        name="byteTrackDemo"
        component={ByteTrackDemo}
        options={{ title: "ByteTrack demo" }}
      />
      <navigate.Screen
        name="guideFollowing"
        component={GuideFollowing}
        options={{ title: "Live person tracking" }}
      />
    </navigate.Navigator>
  );
}
