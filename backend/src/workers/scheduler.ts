import { HoldExpiryWorker } from './holdExpiryWorker.js';
import { WaitlistWorker } from './waitlistWorker.js';
import { EmailWorker } from './emailWorker.js';

export class WorkerScheduler {
    private isRunning = false;
    private timer: NodeJS.Timeout | null = null;
    private holdWorker = new HoldExpiryWorker();
    private waitlistWorker = new WaitlistWorker();
    private emailWorker = new EmailWorker();
    
    constructor(private intervalMs: number = 5000, private batchSize = 20) {}

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        
        if (process.env.NODE_ENV !== 'test') {
            console.log(`WorkerScheduler started: Polling every ${this.intervalMs}ms`);
        }

        const loop = async () => {
            if (!this.isRunning) return;

            try {
                await this.holdWorker.processExpiredHolds(this.batchSize);
                await this.waitlistWorker.processWaitlist(this.batchSize);
                await this.emailWorker.processEmails(this.batchSize);
            } catch (err) {
                console.error('Worker loop encountered an unexpected error:', err);
            }

            if (this.isRunning) {
                this.timer = setTimeout(loop, this.intervalMs);
            }
        };

        // Start initial loop
        this.timer = setTimeout(loop, this.intervalMs);
    }

    stop() {
        this.isRunning = false;
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        if (process.env.NODE_ENV !== 'test') {
            console.log('WorkerScheduler stopped.');
        }
    }
}

export const defaultScheduler = new WorkerScheduler();
