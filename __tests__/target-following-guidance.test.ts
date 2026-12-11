import {
  getTargetFollowingGuidance,
  type BoundingBox,
} from "../src/target-following-guidance";

const box = (xmin: number, ymin: number, xmax: number, ymax: number) => ({
  xmin,
  ymin,
  xmax,
  ymax,
});

describe("getTargetFollowingGuidance", () => {
  it("advises moving toward an undersized target and aligning left", () => {
    const guidance = getTargetFollowingGuidance(
      box(10, 10, 30, 30),
      { width: 100, height: 100 },
      { desiredAreaRatio: 0.16, areaTolerance: 0.02 },
    );

    expect(guidance).toEqual({
      horizontalCorrection: "left",
      rangeCorrection: "approach",
      observedAreaRatio: 0.04,
    });
  });

  it("advises moving away from an oversized target and aligning right", () => {
    const guidance = getTargetFollowingGuidance(
      box(60, 20, 100, 60),
      { width: 100, height: 100 },
      { desiredAreaRatio: 0.05, areaTolerance: 0.01 },
    );

    expect(guidance).toEqual({
      horizontalCorrection: "right",
      rangeCorrection: "retreat",
      observedAreaRatio: 0.16,
    });
  });

  it("holds both corrections when size and alignment are within tolerance", () => {
    const guidance = getTargetFollowingGuidance(
      box(40, 40, 60, 60),
      { width: 100, height: 100 },
      {
        desiredAreaRatio: 0.05,
        areaTolerance: 0.02,
        horizontalTolerance: 0.05,
      },
    );

    expect(guidance.horizontalCorrection).toBe("hold");
    expect(guidance.rangeCorrection).toBe("hold");
  });

  it("accepts ByteTrack-shaped boxes without depending on its type", () => {
    const trackedBox: BoundingBox & { format: "xyxy" } = {
      format: "xyxy",
      ...box(40, 40, 60, 60),
    };

    expect(
      getTargetFollowingGuidance(
        trackedBox,
        { width: 100, height: 100 },
        { desiredAreaRatio: 0.04 },
      ).rangeCorrection,
    ).toBe("hold");
  });

  it("rejects invalid desired area ratios", () => {
    expect(() =>
      getTargetFollowingGuidance(
        box(10, 10, 30, 30),
        { width: 100, height: 100 },
        { desiredAreaRatio: 0 },
      ),
    ).toThrow(RangeError);
  });
});
