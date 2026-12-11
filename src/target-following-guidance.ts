export type BoundingBox = Readonly<{
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}>;

export type FrameSize = Readonly<{
  width: number;
  height: number;
}>;

/** Ratios are fractions of the frame; horizontalTolerance is relative to its width. */
export type TargetFollowingOptions = Readonly<{
  desiredAreaRatio: number;
  areaTolerance?: number;
  horizontalTolerance?: number;
}>;

/** Relative corrections only; these are not motor commands. */
export type TargetFollowingGuidance = Readonly<{
  horizontalCorrection: "left" | "right" | "hold";
  rangeCorrection: "approach" | "retreat" | "hold";
  observedAreaRatio: number;
}>;

export function getTargetFollowingGuidance(
  targetBox: BoundingBox,
  frame: FrameSize,
  options: TargetFollowingOptions,
): TargetFollowingGuidance {
  validateBox(targetBox);
  validateFrame(frame);
  if (
    targetBox.xmin < 0 ||
    targetBox.ymin < 0 ||
    targetBox.xmax > frame.width ||
    targetBox.ymax > frame.height
  ) {
    throw new RangeError("Target box must be within the frame bounds");
  }

  const areaTolerance = options.areaTolerance ?? 0.02;
  const horizontalTolerance = options.horizontalTolerance ?? 0.05;
  if (
    !Number.isFinite(options.desiredAreaRatio) ||
    options.desiredAreaRatio <= 0 ||
    options.desiredAreaRatio > 1
  ) {
    throw new RangeError(
      "desiredAreaRatio must be greater than 0 and at most 1",
    );
  }
  if (
    !Number.isFinite(areaTolerance) ||
    areaTolerance < 0 ||
    areaTolerance > 1
  ) {
    throw new RangeError("areaTolerance must be between 0 and 1");
  }
  if (
    !Number.isFinite(horizontalTolerance) ||
    horizontalTolerance < 0 ||
    horizontalTolerance >= 0.5
  ) {
    throw new RangeError("horizontalTolerance must be between 0 and 0.5");
  }

  const boxWidth = targetBox.xmax - targetBox.xmin;
  const boxHeight = targetBox.ymax - targetBox.ymin;
  if (boxWidth === 0 || boxHeight === 0) {
    throw new RangeError("Target box must have a non-zero area");
  }
  const observedAreaRatio =
    (boxWidth * boxHeight) / (frame.width * frame.height);
  if (!Number.isFinite(observedAreaRatio)) {
    throw new RangeError("Target box area ratio must be finite");
  }

  const centerX = (targetBox.xmin + targetBox.xmax) / 2;
  const horizontalOffset = centerX / frame.width - 0.5;
  const horizontalCorrection =
    horizontalOffset < -horizontalTolerance
      ? "left"
      : horizontalOffset > horizontalTolerance
        ? "right"
        : "hold";

  const sizeError = observedAreaRatio - options.desiredAreaRatio;
  const rangeCorrection =
    sizeError < -areaTolerance
      ? "approach"
      : sizeError > areaTolerance
        ? "retreat"
        : "hold";

  return {
    horizontalCorrection,
    rangeCorrection,
    observedAreaRatio,
  };
}

function validateBox(box: BoundingBox): void {
  const coordinates = [box.xmin, box.ymin, box.xmax, box.ymax];
  if (!coordinates.every(Number.isFinite)) {
    throw new TypeError("Bounding box coordinates must be finite numbers");
  }
  if (box.xmax < box.xmin || box.ymax < box.ymin) {
    throw new RangeError(
      "Bounding box maximums must not be less than minimums",
    );
  }
}

function validateFrame(frame: FrameSize): void {
  if (
    !Number.isFinite(frame.width) ||
    !Number.isFinite(frame.height) ||
    frame.width <= 0 ||
    frame.height <= 0
  ) {
    throw new RangeError("Frame dimensions must be finite positive numbers");
  }
}
