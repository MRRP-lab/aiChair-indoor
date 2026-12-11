import { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  ByteTrack,
  type ByteTrackDetection,
  type TrackedObject,
} from "../tracking/bytetrack";

const SCENE_WIDTH = 320;
const SCENE_HEIGHT = 260;
const FRAME_COUNT = 24;
const TRACK_COLORS: Record<number, string> = {
  1: "#32d6c5",
  2: "#ffb454",
};

function makeDetections(frame: number): ByteTrackDetection[] {
  const personA: ByteTrackDetection = {
    box: {
      format: "xyxy",
      xmin: 20 + frame * 6,
      ymin: 38,
      xmax: 72 + frame * 6,
      ymax: 112,
    },
    confidence: frame > 0 && frame % 5 === 0 ? 0.32 : 0.91,
  };
  const personB: ByteTrackDetection = {
    box: {
      format: "xyxy",
      xmin: 222 - frame * 4,
      ymin: 154,
      xmax: 274 - frame * 4,
      ymax: 228,
    },
    confidence: 0.84,
  };

  const detections =
    frame === 13 || frame === 14 ? [personA] : [personA, personB];
  return frame % 2 === 0 ? detections : detections.slice().reverse();
}

export default function ByteTrackDemo() {
  const tracker = useRef(new ByteTrack());
  const frameNumber = useRef(0);
  const [frame, setFrame] = useState(0);
  const [trackedObjects, setTrackedObjects] = useState<TrackedObject[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);

  const advanceFrame = useCallback(() => {
    if (frameNumber.current >= FRAME_COUNT) {
      setIsPlaying(false);
      return;
    }

    frameNumber.current += 1;
    setFrame(frameNumber.current);
    setTrackedObjects(
      tracker.current.update(makeDetections(frameNumber.current)),
    );
    if (frameNumber.current >= FRAME_COUNT) setIsPlaying(false);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(advanceFrame, 850);
    return () => clearInterval(timer);
  }, [advanceFrame, isPlaying]);

  const reset = () => {
    tracker.current = new ByteTrack();
    frameNumber.current = 0;
    setFrame(0);
    setTrackedObjects([]);
    setIsPlaying(false);
  };

  const isOcclusionFrame = frame === 13 || frame === 14;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>TRACKING PLAYBACK</Text>
        <Text style={styles.title}>ByteTrack demo</Text>
        <Text style={styles.description}>
          Follow two simulated people as detections move, change confidence, and
          briefly disappear.
        </Text>

        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            SIMULATION · No camera or live detections
          </Text>
        </View>

        <View
          accessibilityLabel={`Tracking scene, frame ${frame} of ${FRAME_COUNT}`}
          style={styles.scene}
        >
          <View style={styles.laneTop} />
          <View style={styles.laneBottom} />
          {trackedObjects.map((track) => {
            const color = TRACK_COLORS[track.id] ?? "#b9a4ff";
            const width = track.box.xmax - track.box.xmin;
            const height = track.box.ymax - track.box.ymin;
            const isLowConfidence = track.confidence < 0.5;

            return (
              <View
                key={track.id}
                style={[
                  styles.trackBox,
                  {
                    borderColor: color,
                    backgroundColor: `${color}18`,
                    height,
                    left: `${(track.box.xmin / SCENE_WIDTH) * 100}%`,
                    top: track.box.ymin,
                    width: `${(width / SCENE_WIDTH) * 100}%`,
                  },
                ]}
              >
                <Text style={[styles.trackLabel, { color }]}>
                  ID {track.id} · {track.confidence.toFixed(2)}
                  {isLowConfidence ? " · LOW" : ""}
                </Text>
              </View>
            );
          })}
          {frame === 0 && (
            <Text style={styles.startPrompt}>Start playback to begin</Text>
          )}
        </View>

        <View style={styles.frameRow}>
          <Text style={styles.frameLabel}>FRAME</Text>
          <Text style={styles.frameValue}>
            {String(frame).padStart(2, "0")} / {FRAME_COUNT}
          </Text>
        </View>

        <Text style={styles.event}>
          {frame === 0
            ? "Waiting for first simulated detections."
            : isOcclusionFrame
              ? "Person B is temporarily occluded; its track is kept alive."
              : trackedObjects.some((track) => track.confidence < 0.5)
                ? "Low-confidence detection matched to its existing track."
                : "Detection order changes each frame; track IDs stay with each person."}
        </Text>

        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View
              style={[styles.legendDot, { backgroundColor: TRACK_COLORS[1] }]}
            />
            <Text style={styles.legendText}>Person A</Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[styles.legendDot, { backgroundColor: TRACK_COLORS[2] }]}
            />
            <Text style={styles.legendText}>Person B</Text>
          </View>
        </View>

        <View style={styles.controls}>
          <View style={styles.controlButton}>
            <Button
              title={isPlaying ? "Pause" : "Play"}
              onPress={() => setIsPlaying((playing) => !playing)}
              disabled={!isPlaying && frame >= FRAME_COUNT}
            />
          </View>
          <View style={styles.controlButton}>
            <Button
              title="Next frame"
              onPress={advanceFrame}
              disabled={isPlaying || frame >= FRAME_COUNT}
            />
          </View>
          <View style={styles.controlButton}>
            <Button title="Reset" onPress={reset} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#101820",
  },
  content: {
    padding: 20,
    paddingBottom: 36,
  },
  eyebrow: {
    color: "#32d6c5",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  title: {
    color: "#f4f7fa",
    fontSize: 28,
    fontWeight: "700",
  },
  description: {
    color: "#afbbc5",
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  notice: {
    alignSelf: "flex-start",
    backgroundColor: "#21313a",
    borderRadius: 6,
    marginTop: 16,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  noticeText: {
    color: "#d2e0e5",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  scene: {
    backgroundColor: "#18232b",
    borderColor: "#34434d",
    borderRadius: 12,
    borderWidth: 1,
    height: 260,
    marginTop: 16,
    overflow: "hidden",
    position: "relative",
  },
  laneTop: {
    borderBottomColor: "#283640",
    borderBottomWidth: 1,
    left: 0,
    position: "absolute",
    right: 0,
    top: 130,
  },
  laneBottom: {
    borderBottomColor: "#283640",
    borderBottomWidth: 1,
    left: 0,
    position: "absolute",
    right: 0,
    top: 246,
  },
  trackBox: {
    borderRadius: 5,
    borderWidth: 2,
    position: "absolute",
  },
  trackLabel: {
    backgroundColor: "#101820",
    fontSize: 11,
    fontWeight: "700",
    left: -2,
    overflow: "hidden",
    paddingHorizontal: 4,
    paddingVertical: 2,
    position: "absolute",
    top: -21,
  },
  startPrompt: {
    alignSelf: "center",
    color: "#83929c",
    fontSize: 14,
    position: "absolute",
    top: 122,
  },
  frameRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 16,
  },
  frameLabel: {
    color: "#83929c",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  frameValue: {
    color: "#f4f7fa",
    fontSize: 14,
    fontVariant: ["tabular-nums"],
    fontWeight: "700",
  },
  event: {
    color: "#d2e0e5",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    minHeight: 42,
  },
  legend: {
    flexDirection: "row",
    gap: 20,
    marginTop: 8,
  },
  legendItem: {
    alignItems: "center",
    flexDirection: "row",
    gap: 7,
  },
  legendDot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  legendText: {
    color: "#afbbc5",
    fontSize: 13,
  },
  controls: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 22,
  },
  controlButton: {
    flexGrow: 1,
  },
});
