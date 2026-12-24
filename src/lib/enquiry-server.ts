// One store and one counter for the life of the server process.
import { enquiryDir, retentionDays } from '../site.ts';
import { createRateLimit, createStore } from './enquiries.ts';

export const store = enquiryDir && retentionDays ? createStore(enquiryDir, retentionDays) : null;
export const allow = createRateLimit();
