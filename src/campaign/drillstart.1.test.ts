import { describe } from 'vitest';
import { jobsBeginFairly, seededHands } from '../test/drillstart';

describe('every drill of the campaign’s jobs begins fairly (first share)', () => {
  seededHands();
  jobsBeginFairly(1);
});
