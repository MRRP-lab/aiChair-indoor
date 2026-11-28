import { StyleSheet, Text, View } from "react-native";
import type { BoundingBox, ImageBuffer } from "react-native-executorch/cv";
import {
    Camera,
    useCameraDevice,
    useFrameOutput,
} from "react-native-vision-camera";
import { type GPUFrame, useResizer } from "react-native-vision-camera-resizer";
import { scheduleOnRN } from "react-native-worklets";
import { YOLO_MODEL_INPUT_SIZE, type YoloDetector } from "@/src/vision/yolo";
import { useCallback, useState } from "react";
import type { ObjectDetection } from "react-native-executorch";

type PersonDetection = ObjectDetection<"xyxy", string> & {
    readonly label: "person";
};
type DetectionResult = {
    people: PersonDetection[];
    frameW: number;
    frameH: number;
};

const isPerson = (d: ObjectDetection<"xyxy", string>): d is PersonDetection => {
    "worklet";
    return d.label === "person";
};

const styles = StyleSheet.create({
    boundingBox: {
        position: "absolute",
        borderWidth: 2,
        borderColor: "#00FF00",
        borderRadius: 4,
    },
});

const M = YOLO_MODEL_INPUT_SIZE.width;
// 90° clockwise rotation
const rotateBox = (b: BoundingBox<"xyxy">) => ({
    xmin: M - b.ymax,
    xmax: M - b.ymin,
    ymin: b.xmin,
    ymax: b.xmax,
});

export default function GuideTrackingScreen({
    detector,
}: {
    detector: YoloDetector;
}) {
    const device = useCameraDevice("back");

    const { detectObjectsWorklet } = detector;
    const [result, setResult] = useState<DetectionResult>({
        people: [],
        frameW: 0,
        frameH: 0,
    });
    const [viewSize, setViewSize] = useState({ width: 0, height: 0 });

    const { resizer } = useResizer({
        ...YOLO_MODEL_INPUT_SIZE,
        channelOrder: "rgb",
        dataType: "uint8",
        scaleMode: "cover",
        pixelLayout: "interleaved", // "hwc" layout ImageBuffer expects
    });

    const onResult = useCallback((r: DetectionResult) => {
        setResult((prev) =>
            prev.people.length === 0 && r.people.length === 0 ? prev : r,
        );
    }, []);

    const frameOutput = useFrameOutput({
        pixelFormat: "yuv",
        dropFramesWhileBusy: true,
        onFrame(frame) {
            "worklet";
            if (!resizer || !detectObjectsWorklet) {
                frame.dispose();
                return;
            }
            let resized: GPUFrame | undefined;
            try {
                resized = resizer.resize(frame);
                const data = new Uint8Array(resized.getPixelBuffer());
                const input: ImageBuffer = {
                    data,
                    ...YOLO_MODEL_INPUT_SIZE,
                    format: "rgb",
                    layout: "hwc",
                };

                const people = detectObjectsWorklet(input).filter(isPerson);
                scheduleOnRN(onResult, {
                    people,
                    frameW: frame.width,
                    frameH: frame.height,
                });
            } catch (e) {
                // camera unmounted or frame closed
                console.log("Error: ", e);
            } finally {
                resized?.dispose();
                frame.dispose();
            }
        },
    });

    if (device == null) {
        return <Failure error="Failed to set up the camera" />;
    }

    const { people, frameW: rawW, frameH: rawH } = result;
    const { width: viewW, height: viewH } = viewSize;
    const frameW = rawH;
    const frameH = rawW;
    const ready = viewW > 0 && frameW > 0;

    return (
        <View
            style={{ flex: 1 }}
            onLayout={(e) => setViewSize(e.nativeEvent.layout)}
        >
            <Camera
                style={StyleSheet.absoluteFill}
                device={device}
                isActive
                resizeMode="cover"
                orientationSource="interface"
                outputs={[frameOutput]}
            />
            {ready && (
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                    {people.map((p, i) => (
                        <View
                            key={i}
                            style={[
                                styles.boundingBox,
                                modelToView(
                                    rotateBox({
                                        format: "xyxy",
                                        ...rotateBox(p.box),
                                    }),
                                    frameW,
                                    frameH,
                                    viewW,
                                    viewH,
                                ),
                            ]}
                        />
                    ))}
                </View>
            )}
        </View>
    );
}

function modelToView(
    b: { xmin: number; ymin: number; xmax: number; ymax: number },
    frameW: number,
    frameH: number,
    viewW: number,
    viewH: number,
) {
    // model square is the centered square crop of the frame
    const side = Math.min(frameW, frameH);
    const s1 = side / YOLO_MODEL_INPUT_SIZE.width;
    const ox = (frameW - side) / 2;
    const oy = (frameH - side) / 2;

    // preview is the frame cover-fitted into the view
    const s2 = Math.max(viewW / frameW, viewH / frameH);
    const px = (viewW - frameW * s2) / 2;
    const py = (viewH - frameH * s2) / 2;

    const toX = (x: number) => (x * s1 + ox) * s2 + px;
    const toY = (y: number) => (y * s1 + oy) * s2 + py;

    return {
        left: toX(b.xmin),
        top: toY(b.ymin),
        width: (b.xmax - b.xmin) * s1 * s2,
        height: (b.ymax - b.ymin) * s1 * s2,
    };
}

function Failure({ error }: { error: string }) {
    return (
        <View
            style={{ flex: 1, justifyContent: "center", alignItems: "center" }}
        >
            <Text>{error}</Text>
        </View>
    );
}
