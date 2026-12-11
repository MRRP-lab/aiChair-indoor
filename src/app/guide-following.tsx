import { useEffect } from "react";
import { useIsFocused } from "@react-navigation/native";
import { Button, StyleSheet, Text, View } from "react-native";
import { useObjectDetector } from "react-native-executorch";
import { useCameraPermission } from "react-native-vision-camera";
import GuideTrackingScreen from "../components/guide-tracking-screen";
import ModelLoadingScreen from "../components/model-loading-screen";
import { YOLO_MODEL } from "../vision/yolo";

export default function GuideFollowing() {
  const isFocused = useIsFocused();
  const { hasPermission, requestPermission } = useCameraPermission();
  const detector = useObjectDetector(YOLO_MODEL);

  useEffect(() => {
    if (isFocused && !hasPermission) void requestPermission();
  }, [hasPermission, isFocused, requestPermission]);

  if (!hasPermission) {
    return (
      <View style={styles.messageScreen}>
        <Text style={styles.message}>
          Camera permission is needed for live person tracking.
        </Text>
        <Button title="Grant camera permission" onPress={requestPermission} />
      </View>
    );
  }

  if (detector.error) {
    return (
      <View style={styles.messageScreen}>
        <Text style={styles.message}>
          Could not load the vision model: {detector.error.message}
        </Text>
      </View>
    );
  }

  if (!detector.isReady) {
    return <ModelLoadingScreen progress={detector.downloadProgress} />;
  }

  return <GuideTrackingScreen detector={detector} isActive={isFocused} />;
}

const styles = StyleSheet.create({
  messageScreen: {
    alignItems: "center",
    backgroundColor: "#101820",
    flex: 1,
    gap: 16,
    justifyContent: "center",
    padding: 24,
  },
  message: {
    color: "#f4f7fa",
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
  },
});
