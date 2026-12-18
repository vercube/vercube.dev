import { MemoryStrategy } from '@vercube/queue/strategies/MemoryStrategy';
import type { QueueEvent } from './events';
import type { QueueTypes } from '@vercube/queue';

/** Header naming a job across its attempts: every retry is published under a new id. */
const KEY_HEADER = 'x-demo-key';

/** The memory transport, which also says when a job is published and when a worker takes it. */
export class TracedMemoryStrategy extends MemoryStrategy {
  /** Gets every event. */
  public static emit: (event: QueueEvent) => void = () => {};

  /** Keys by the id of the attempt being run. */
  public static readonly keys: Map<string, string> = new Map();

  public override async publish(request: QueueTypes.PublishRequest): Promise<QueueTypes.JobRef> {
    const key = (request.headers[KEY_HEADER] ??= crypto.randomUUID().slice(0, 8));

    TracedMemoryStrategy.emit({
      type: 'published',
      key,
      attempt: Number(request.headers['x-attempt'] ?? 1),
      delay: request.options.delay ?? 0,
    });

    return super.publish(request);
  }

  public override consume(request: QueueTypes.ConsumeRequest): Promise<QueueTypes.ConsumerHandle> {
    return super.consume({
      ...request,
      dispatch: async (job) => {
        const key = job.headers[KEY_HEADER]!;

        TracedMemoryStrategy.keys.set(job.id, key);
        TracedMemoryStrategy.emit({ type: 'started', key, attempt: job.attempt });

        try {
          await request.dispatch(job);
        } finally {
          TracedMemoryStrategy.keys.delete(job.id);
        }
      },
    });
  }
}
