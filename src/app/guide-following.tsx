import { useEffect } from "react";
import { useObjectDetector } from "react-native-executorch";
import { useCameraPermission } from "react-native-vision-camera";
import { YOLO_MODEL } from "@/src/vision/yolo";
import ModelLoadingScreen from "../components/model-loading-screen";
import GuideTrackingScreen from "../components/guide-tracking-screen";

export default function GuideFollowing() {
  const { hasPermission, requestPermission } = useCameraPermission();
  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, [hasPermission, requestPermission]);

  const detector = useObjectDetector(YOLO_MODEL);
  if (!detector.isReady) {
    return <ModelLoadingScreen progress={detector.downloadProgress} />;
  } else {
    return <GuideTrackingScreen detector={detector} />;
  }
}
