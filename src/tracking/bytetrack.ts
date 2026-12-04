export type ByteTrackBox = {
    format: "xyxy";
    xmin: number;
    ymin: number;
    xmax: number;
    ymax: number;
};

export type ByteTrackDetection = {
    box: ByteTrackBox;
    confidence: number;
};

export type TrackedObject = ByteTrackDetection & {
    id: number;
};

type Track = TrackedObject & {
    velocity: Omit<ByteTrackBox, "format">;
    missedFrames: number;
};

type Match = {
    track: Track;
    detectionIndex: number;
};

const LOW_SCORE_THRESHOLD = 0.1;
const HIGH_SCORE_THRESHOLD = 0.5;
const NEW_TRACK_THRESHOLD = 0.6;
const TRACK_BUFFER = 30;
const HIGH_SCORE_MIN_IOU = 0.3;
const LOW_SCORE_MIN_IOU = 0.5;

export const BYTE_TRACK_MIN_CONFIDENCE = LOW_SCORE_THRESHOLD;

export class ByteTrack {
    private tracks: Track[] = [];
    private nextId = 1;

    update(detections: readonly ByteTrackDetection[]): TrackedObject[] {
        const validDetections = detections.filter(
            (detection) =>
                Number.isFinite(detection.confidence) &&
                detection.confidence >= LOW_SCORE_THRESHOLD,
        );
        const highScoreDetections = validDetections.filter(
            (detection) => detection.confidence >= HIGH_SCORE_THRESHOLD,
        );
        const lowScoreDetections = validDetections.filter(
            (detection) => detection.confidence < HIGH_SCORE_THRESHOLD,
        );
        const matchedTracks = new Set<number>();
        const matchedHighDetections = new Set<number>();

        const candidates = this.tracks.filter(
            (track) => track.missedFrames <= TRACK_BUFFER,
        );
        const highMatches = associate(
            candidates,
            highScoreDetections,
            HIGH_SCORE_MIN_IOU,
        );
        for (const match of highMatches) {
            this.updateTrack(
                match.track,
                highScoreDetections[match.detectionIndex],
            );
            matchedTracks.add(match.track.id);
            matchedHighDetections.add(match.detectionIndex);
        }

        const activeUnmatched = candidates.filter(
            (track) => track.missedFrames === 0 && !matchedTracks.has(track.id),
        );
        const remainingLowDetections = lowScoreDetections;
        const lowMatches = associate(
            activeUnmatched,
            remainingLowDetections,
            LOW_SCORE_MIN_IOU,
        );
        for (const match of lowMatches) {
            this.updateTrack(
                match.track,
                remainingLowDetections[match.detectionIndex],
            );
            matchedTracks.add(match.track.id);
        }

        this.tracks = this.tracks.filter((track) => {
            if (matchedTracks.has(track.id)) return true;
            track.missedFrames += 1;
            return track.missedFrames <= TRACK_BUFFER;
        });

        for (let index = 0; index < highScoreDetections.length; index += 1) {
            const detection = highScoreDetections[index];
            if (
                matchedHighDetections.has(index) ||
                detection.confidence < NEW_TRACK_THRESHOLD
            ) {
                continue;
            }
            this.tracks.push({
                ...detection,
                id: this.nextId++,
                velocity: { xmin: 0, ymin: 0, xmax: 0, ymax: 0 },
                missedFrames: 0,
            });
        }

        return this.tracks
            .filter((track) => track.missedFrames === 0)
            .map(({ id, box, confidence }) => ({ id, box, confidence }));
    }

    private updateTrack(track: Track, detection: ByteTrackDetection) {
        const elapsedFrames = track.missedFrames + 1;
        const smoothing = 0.5;
        track.velocity = {
            xmin:
                track.velocity.xmin * smoothing +
                ((detection.box.xmin - track.box.xmin) / elapsedFrames) *
                    (1 - smoothing),
            ymin:
                track.velocity.ymin * smoothing +
                ((detection.box.ymin - track.box.ymin) / elapsedFrames) *
                    (1 - smoothing),
            xmax:
                track.velocity.xmax * smoothing +
                ((detection.box.xmax - track.box.xmax) / elapsedFrames) *
                    (1 - smoothing),
            ymax:
                track.velocity.ymax * smoothing +
                ((detection.box.ymax - track.box.ymax) / elapsedFrames) *
                    (1 - smoothing),
        };
        track.box = detection.box;
        track.confidence = detection.confidence;
        track.missedFrames = 0;
    }
}

function associate(
    tracks: readonly Track[],
    detections: readonly ByteTrackDetection[],
    minimumIoU: number,
): Match[] {
    if (tracks.length === 0 || detections.length === 0) return [];

    const overlaps = tracks.map((track) =>
        detections.map((detection) =>
            intersectionOverUnion(predict(track), detection.box),
        ),
    );
    const assignments = minimumCostAssignment(
        overlaps.map((row) =>
            row.map((iou) => (iou >= minimumIoU ? 1 - iou : 1_000_000)),
        ),
    );

    return assignments
        .filter(
            ([trackIndex, detectionIndex]) =>
                overlaps[trackIndex][detectionIndex] >= minimumIoU,
        )
        .map(([trackIndex, detectionIndex]) => ({
            track: tracks[trackIndex],
            detectionIndex,
        }));
}

function predict(track: Track): ByteTrackBox {
    const frames = track.missedFrames + 1;
    return {
        format: "xyxy",
        xmin: track.box.xmin + track.velocity.xmin * frames,
        ymin: track.box.ymin + track.velocity.ymin * frames,
        xmax: track.box.xmax + track.velocity.xmax * frames,
        ymax: track.box.ymax + track.velocity.ymax * frames,
    };
}

function intersectionOverUnion(a: ByteTrackBox, b: ByteTrackBox): number {
    const intersectionWidth = Math.max(
        0,
        Math.min(a.xmax, b.xmax) - Math.max(a.xmin, b.xmin),
    );
    const intersectionHeight = Math.max(
        0,
        Math.min(a.ymax, b.ymax) - Math.max(a.ymin, b.ymin),
    );
    const intersection = intersectionWidth * intersectionHeight;
    const areaA = Math.max(0, a.xmax - a.xmin) * Math.max(0, a.ymax - a.ymin);
    const areaB = Math.max(0, b.xmax - b.xmin) * Math.max(0, b.ymax - b.ymin);
    const union = areaA + areaB - intersection;
    return union > 0 ? intersection / union : 0;
}

function minimumCostAssignment(
    costs: readonly (readonly number[])[],
): number[][] {
    if (costs.length === 0 || costs[0].length === 0) return [];
    if (costs.length > costs[0].length) {
        return minimumCostAssignment(transpose(costs)).map(([column, row]) => [
            row,
            column,
        ]);
    }

    const rowCount = costs.length;
    const columnCount = costs[0].length;
    const rowPotentials = new Array<number>(rowCount + 1).fill(0);
    const columnPotentials = new Array<number>(columnCount + 1).fill(0);
    const assignedRows = new Array<number>(columnCount + 1).fill(0);
    const previousColumns = new Array<number>(columnCount + 1).fill(0);

    for (let row = 1; row <= rowCount; row += 1) {
        assignedRows[0] = row;
        let currentColumn = 0;
        const minimumCosts = new Array<number>(columnCount + 1).fill(
            Number.POSITIVE_INFINITY,
        );
        const visited = new Array<boolean>(columnCount + 1).fill(false);

        do {
            visited[currentColumn] = true;
            const currentRow = assignedRows[currentColumn];
            let delta = Number.POSITIVE_INFINITY;
            let nextColumn = 0;

            for (let column = 1; column <= columnCount; column += 1) {
                if (visited[column]) continue;
                const reducedCost =
                    costs[currentRow - 1][column - 1] -
                    rowPotentials[currentRow] -
                    columnPotentials[column];
                if (reducedCost < minimumCosts[column]) {
                    minimumCosts[column] = reducedCost;
                    previousColumns[column] = currentColumn;
                }
                if (minimumCosts[column] < delta) {
                    delta = minimumCosts[column];
                    nextColumn = column;
                }
            }

            for (let column = 0; column <= columnCount; column += 1) {
                if (visited[column]) {
                    rowPotentials[assignedRows[column]] += delta;
                    columnPotentials[column] -= delta;
                } else {
                    minimumCosts[column] -= delta;
                }
            }
            currentColumn = nextColumn;
        } while (assignedRows[currentColumn] !== 0);

        do {
            const previousColumn = previousColumns[currentColumn];
            assignedRows[currentColumn] = assignedRows[previousColumn];
            currentColumn = previousColumn;
        } while (currentColumn !== 0);
    }

    const assignments: number[][] = [];
    for (let column = 1; column <= columnCount; column += 1) {
        if (assignedRows[column] !== 0) {
            assignments.push([assignedRows[column] - 1, column - 1]);
        }
    }
    return assignments;
}

function transpose(matrix: readonly (readonly number[])[]): number[][] {
    return matrix[0].map((_, column) => matrix.map((row) => row[column]));
}
