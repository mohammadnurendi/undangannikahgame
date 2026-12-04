import { cleanupE2eGuests } from './game';

// Removes the "Uji E2E …" guests that game tests created in the local dev database.
export default function teardown(): void {
    try {
        cleanupE2eGuests();
    } catch (error) {
        console.warn('E2E guest cleanup skipped:', (error as Error).message);
    }
}
