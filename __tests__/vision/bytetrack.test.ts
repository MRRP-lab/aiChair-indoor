import { ByteTrack, type ByteTrackDetection } from "../../src/tracking/bytetrack";

const detection = (xmin: number, confidence: number): ByteTrackDetection => ({
    box: {
        format: "xyxy",
        xmin,
        ymin: 10,
        xmax: xmin + 20,
        ymax: 50,
    },
    confidence,
});

describe("ByteTrack", () => {
    it("recovers a track with a low-confidence detection", () => {
        const tracker = new ByteTrack();
        const [initialTrack] = tracker.update([detection(10, 0.9)]);
        const [recoveredTrack] = tracker.update([detection(10, 0.2)]);

        expect(recoveredTrack.id).toBe(initialTrack.id);
        expect(recoveredTrack.confidence).toBe(0.2);
    });

    it("keeps IDs attached to objects when detection order changes", () => {
        const tracker = new ByteTrack();
        const initialTracks = tracker.update([
            detection(10, 0.9),
            detection(100, 0.9),
        ]);
        const nextTracks = tracker.update([
            detection(100, 0.8),
            detection(10, 0.8),
        ]);

        expect(nextTracks.find((track) => track.box.xmin === 10)?.id).toBe(
            initialTracks.find((track) => track.box.xmin === 10)?.id,
        );
        expect(nextTracks.find((track) => track.box.xmin === 100)?.id).toBe(
            initialTracks.find((track) => track.box.xmin === 100)?.id,
        );
    });

    it("expires tracks after the lost-track buffer", () => {
        const tracker = new ByteTrack();
        tracker.update([detection(10, 0.9)]);

        for (let frame = 0; frame < 31; frame += 1) {
            tracker.update([]);
        }

        expect(tracker.update([])).toHaveLength(0);
    });
});
