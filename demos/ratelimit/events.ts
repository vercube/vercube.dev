export type LimitLane = 'fixed' | 'sliding';

/** What two limits with the same settings do with the same requests. */
export type LimitEvent =
  /** The window started, or had this much left when the recording began. */
  | { type: 'window'; left: number; length: number }
  /** A request reached both limits. Tells what each of them said. */
  | { type: 'request'; allowed: Record<LimitLane, boolean> }
  /** How much of the limit is used up, as the algorithm counts it. */
  | { type: 'used'; used: Record<LimitLane, number> }
  /** How many requests got through in the last five seconds. */
  | { type: 'passed'; passed: Record<LimitLane, number> };
