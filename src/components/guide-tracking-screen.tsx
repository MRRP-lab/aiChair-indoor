import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import type { ImageBuffer } from "react-native-executorch/cv";
import type { ObjectDetection } from "react-native-executorch";
import {
  Camera,
  useCameraDevice,
  useFrameOutput,
} from "react-native-vision-camera";
import { type GPUFrame, useResizer } from "react-native-vision-camera-resizer";
import { scheduleOnRN } from "react-native-worklets";
import {
  ByteTrack,
  type ByteTrackDetection,
  type TrackedObject,
} from "../tracking/bytetrack";
import { YOLO_MODEL_INPUT_SIZE, type YoloDetector } from "../vision/yolo";

type PersonDetection = ObjectDetection<"xyxy", string> & {
  readonly label: "person";
};

type DetectionResult = {
  people: PersonDetection[];
  frameWidth: number;
  frameHeight: number;
};

const isPerson = (
  detection: ObjectDetection<"xyxy", string>,
): detection is PersonDetection => {
  "worklet";
  return detection.label === "person";
};

const TRACK_COLORS = ["#32d6c5", "#ffb454", "#b9a4ff", "#ff748c", "#81b4ff"];

export default function GuideTrackingScreen({
  detector,
  isActive,
}: {
  detector: YoloDetector;
  isActive: boolean;
}) {
  const device = useCameraDevice("back");
  const tracker = useRef(new ByteTrack());
  const [tracks, setTracks] = useState<TrackedObject[]>([]);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [viewSize, setViewSize] = useState({ width: 0, height: 0 });

  const { resizer } = useResizer({
    ...YOLO_MODEL_INPUT_SIZE,
    channelOrder: "rgb",
    dataType: "uint8",
    scaleMode: "cover",
    pixelLayout: "interleaved",
  });

  const onResult = useCallback((result: DetectionResult) => {
    const detections: ByteTrackDetection[] = result.people.map(
      ({ box, confidence }) => ({ box, confidence }),
    );
    setTracks(tracker.current.update(detections));
    setFrameSize({ width: result.frameWidth, height: result.frameHeight });
  }, []);

  const { detectObjectsWorklet } = detector;
  const frameOutput = useFrameOutput({
    pixelFormat: "yuv",
    dropFramesWhileBusy: true,
    enablePhysicalBufferRotation: true,
    onFrame(frame) {
      "worklet";
      if (!resizer || !detectObjectsWorklet) {
        frame.dispose();
        return;
      }

      let resized: GPUFrame | undefined;
      try {
        resized = resizer.resize(frame);
        const input: ImageBuffer = {
          data: new Uint8Array(resized.getPixelBuffer()),
          ...YOLO_MODEL_INPUT_SIZE,
          format: "rgb",
          layout: "hwc",
        };
        const people = detectObjectsWorklet(input).filter(isPerson);
        scheduleOnRN(onResult, {
          people,
          frameWidth: frame.width,
          frameHeight: frame.height,
        });
      } catch (error) {
        console.error("Camera object detection failed:", error);
      } finally {
        resized?.dispose();
        frame.dispose();
      }
    },
  });

  const onLayout = (event: LayoutChangeEvent) => {
    setViewSize(event.nativeEvent.layout);
  };

  if (!device) {
    return (
      <View style={styles.messageScreen}>
        <Text style={styles.message}>No back camera is available.</Text>
      </View>
    );
  }

  const ready =
    viewSize.width > 0 &&
    viewSize.height > 0 &&
    frameSize.width > 0 &&
    frameSize.height > 0;

  return (
    <View style={styles.container} onLayout={onLayout}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={isActive}
        resizeMode="cover"
        orientationSource="interface"
        outputs={[frameOutput]}
      />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {ready &&
          tracks.map((track) => {
            const color = TRACK_COLORS[(track.id - 1) % TRACK_COLORS.length];
            return (
              <View
                key={track.id}
                style={[
                  styles.boundingBox,
                  {
                    borderColor: color,
                    ...modelToView(
                      track.box,
                      frameSize.width,
                      frameSize.height,
                      viewSize.width,
                      viewSize.height,
                    ),
                  },
                ]}
              >
                <Text style={[styles.trackLabel, { color }]}>
                  Person {track.id} · {track.confidence.toFixed(2)}
                </Text>
              </View>
            );
          })}
      </View>
      <View pointerEvents="none" style={styles.status}>
        <Text style={styles.statusTitle}>LIVE PERSON TRACKING</Text>
        <Text style={styles.statusText}>
          {tracks.length === 0
            ? "Looking for people…"
            : `${tracks.length} ${tracks.length === 1 ? "person" : "people"} tracked`}
        </Text>
      </View>
    </View>
  );
}

function modelToView(
  box: { xmin: number; ymin: number; xmax: number; ymax: number },
  frameWidth: number,
  frameHeight: number,
  viewWidth: number,
  viewHeight: number,
) {
  const cropSide = Math.min(frameWidth, frameHeight);
  const modelScale = cropSide / YOLO_MODEL_INPUT_SIZE.width;
  const cropOffsetX = (frameWidth - cropSide) / 2;
  const cropOffsetY = (frameHeight - cropSide) / 2;
  const previewScale = Math.max(
    viewWidth / frameWidth,
    viewHeight / frameHeight,
  );
  const previewOffsetX = (viewWidth - frameWidth * previewScale) / 2;
  const previewOffsetY = (viewHeight - frameHeight * previewScale) / 2;
  const toViewX = (x: number) =>
    (x * modelScale + cropOffsetX) * previewScale + previewOffsetX;
  const toViewY = (y: number) =>
    (y * modelScale + cropOffsetY) * previewScale + previewOffsetY;

  return {
    left: toViewX(box.xmin),
    top: toViewY(box.ymin),
    width: (box.xmax - box.xmin) * modelScale * previewScale,
    height: (box.ymax - box.ymin) * modelScale * previewScale,
  };
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  messageScreen: {
    alignItems: "center",
    backgroundColor: "#101820",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  message: {
    color: "#f4f7fa",
    fontSize: 16,
  },
  boundingBox: {
    borderRadius: 4,
    borderWidth: 2,
    position: "absolute",
  },
  trackLabel: {
    backgroundColor: "#101820",
    fontSize: 12,
    fontWeight: "700",
    left: -2,
    overflow: "hidden",
    paddingHorizontal: 5,
    paddingVertical: 3,
    position: "absolute",
    top: -23,
  },
  status: {
    backgroundColor: "#101820cc",
    borderRadius: 8,
    left: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    position: "absolute",
    top: 16,
  },
  statusTitle: {
    color: "#32d6c5",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  statusText: {
    color: "#f4f7fa",
    fontSize: 14,
    marginTop: 4,
  },
});
